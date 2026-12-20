import { CELLS, METERS, barTicks } from '../public/js/rhythm.js';
import { sendGmail, isGmailConfigured } from './email.js';
import { allowRateLimitedAction, verifyOwnerPassword } from './account.js';
import { playerEmail } from './email-vault.js';
import { uploadStudentRecording, getStudentRecording, deleteStudentRecording } from './recordings.js';
import { sendPushToPlayers } from './push.js';

const json = (data, status = 200, headers = {}) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store', ...headers } });
const encoder = new TextEncoder();
const DEFAULT_RECORDING_MAX_FILE_BYTES = 20 * 1024 * 1024;
const DEFAULT_RECORDING_STUDENT_QUOTA_BYTES = 30 * 1024 * 1024;
const DEFAULT_RECORDING_TOTAL_QUOTA_BYTES = 150 * 1024 * 1024;
const DEFAULT_RECORDING_DAILY_UPLOAD_LIMIT = 10;
const recordingLimit = (value, fallback) => {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
};
async function readBoundedRecording(request, maxBytes) {
  const declared = request.headers.get('Content-Length');
  if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > maxBytes)) {
    throw new Error('too_large');
  }
  const reader = request.body?.getReader();
  if (!reader) throw new Error('invalid_body');
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error('too_large');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (!total) throw new Error('invalid_body');
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}
const digest = async (value) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)))].map((b) => b.toString(16).padStart(2,'0')).join('');
const body = async (request) => {
  const declared = request.headers.get('Content-Length');
  if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > 12000)) throw new Error('too_large');
  const reader = request.body?.getReader();
  if (!reader) throw new Error('invalid_body');
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 12000) {
        await reader.cancel();
        throw new Error('too_large');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (!total) throw new Error('invalid_body');
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder().decode(bytes));
};
const clean = (value, max=100) => String(value || '').trim().slice(0,max);
const token = (bytes=8) => {
  const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const values=new Uint8Array(bytes); crypto.getRandomValues(values);
  return [...values].map(v=>alphabet[v % alphabet.length]).join('');
};
export async function notifyOwners(env, _send=fetch, emailSender=sendGmail) {
  const result=await env.DB.prepare(`SELECT o.player_id,p.id,p.email,p.email_ciphertext,p.email_lookup_hash,p.email_verified
    FROM owner_roles o JOIN players p ON p.id=o.player_id`).all();
  await Promise.allSettled((result.results||[]).map(async (row) => {
    const email=await playerEmail(env,row);
    const jobs=[sendPushToPlayers(env,[row.player_id],{title:'Ta-Te: teacher application',body:'A new teacher application is waiting for review.',url:'/education.html',tag:'teacher-application'})];
    if(email && row.email_verified && isGmailConfigured(env)) {
      jobs.push(emailSender(env,{
        to:email,
        subject:'Ta-Te: a teacher application is waiting',
        text:'A new teacher application is waiting for review. Sign in to Ta-Te and open the Owner dashboard to review it.\n\nThis notification does not include the applicant’s name or application message.',
      }));
    }
    await Promise.allSettled(jobs);
  }));
}
const cookieToken = (request) => {
  const item=(request.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-ta_te_session='));
  return item ? item.slice('__Host-ta_te_session='.length) : '';
};
async function playerFor(request,env) {
  const session=cookieToken(request);
  if(!/^[a-f0-9]{64}$/.test(session)) return null;
  const row=await env.DB.prepare(`SELECT p.id,p.username,p.email,p.email_ciphertext,p.email_lookup_hash,p.email_verified FROM sessions s
    JOIN players p ON p.id=s.player_id WHERE s.token_hash=? AND s.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')`)
    .bind(await digest(session)).first();
  return row ? { ...row, email: await playerEmail(env,row) } : null;
}
async function isOwner(env,id) {
  return env.DB.prepare('SELECT player_id FROM owner_roles WHERE player_id=?').bind(id).first();
}
async function isTeacher(env,id) {
  const [teacher,owner]=await Promise.all([
    env.DB.prepare('SELECT player_id FROM teacher_roles WHERE player_id=?').bind(id).first(),
    env.DB.prepare('SELECT player_id FROM owner_roles WHERE player_id=?').bind(id).first(),
  ]);
  return teacher||owner;
}
async function canTeachClass(env,classId,playerId) {
  return env.DB.prepare("SELECT 1 FROM class_teachers WHERE class_id=? AND teacher_id=? AND status='active'")
    .bind(classId,playerId).first();
}
async function classRow(env,id) {
  return env.DB.prepare('SELECT * FROM classes WHERE id=?').bind(id).first();
}
async function teacherClasses(env,playerId) {
  const r=await env.DB.prepare(`SELECT c.id,c.name,c.description,c.is_open,
    (SELECT COUNT(*) FROM class_memberships m WHERE m.class_id=c.id AND m.status='active') AS students,
    (SELECT COUNT(*) FROM class_memberships m WHERE m.class_id=c.id AND m.status='pending') AS pending
    FROM classes c JOIN class_teachers t ON t.class_id=c.id
    WHERE t.teacher_id=? AND t.status='active' ORDER BY c.created_at DESC`).bind(playerId).all();
  return r.results||[];
}
async function studentClasses(env,playerId) {
  const r=await env.DB.prepare(`SELECT c.id,c.name,c.description,m.status,m.created_at,
    (SELECT COUNT(*) FROM class_teachers t WHERE t.class_id=c.id AND t.status='active') AS teachers
    FROM class_memberships m JOIN classes c ON c.id=m.class_id
    WHERE m.student_id=? AND m.status IN ('active','pending') ORDER BY m.created_at DESC`).bind(playerId).all();
  return r.results||[];
}
function validPattern(pattern,meter,bars) {
  if(!Array.isArray(pattern)||pattern.length<1||pattern.length>64||!Object.hasOwn(METERS,meter)) return false;
  if(pattern.some(id=>typeof id!=='string'||!Object.hasOwn(CELLS,id))) return false;
  const ticks=pattern.reduce((sum,id)=>sum+CELLS[id].len,0);
  return ticks===barTicks(meter)*bars;
}
export async function handleEducationApi(request,env,ctx,emailSender=sendGmail,recordingDeleter=deleteStudentRecording) {
  const path=new URL(request.url).pathname;
  if(!path.startsWith('/api/education')&&!path.startsWith('/api/owner')&&!path.startsWith('/api/classes')&&!path.startsWith('/api/assignments')&&!path.startsWith('/api/recordings')) return null;
  if(request.method!=='GET') {
    const origin=request.headers.get('Origin');
    if(origin&&origin!==new URL(request.url).origin) return json({error:'origin_not_allowed'},403);
  }
  const player=await playerFor(request,env);
  if(!player) return json({error:'not_signed_in'},401);

  // Every state-changing Owner action requires the current password again.
  // Read a clone so the existing route handlers can continue parsing the original body.
  const sensitiveOwnerAction=path==='/api/owner/owners'
    || /^\/api\/owner\/owners\/[a-f0-9-]{36}$/.test(path)
    || /^\/api\/owner\/accounts\/[a-f0-9-]{36}\/deletion-challenge$/.test(path)
    || path==='/api/owner/accounts/delete'
    || path==='/api/owner/email-test'
    || /^\/api\/owner\/teachers\/[a-f0-9-]{36}$/.test(path)
    || /^\/api\/owner\/teacher-applications\/[a-f0-9-]{36}$/.test(path);
  if(sensitiveOwnerAction&&request.method==='POST') {
    if(!await isOwner(env,player.id)) return json({error:'owner_access_required'},403);
    let ownerAction;
    try { ownerAction=await body(request.clone()); }
    catch { return json({error:'invalid_request'},400); }
    const reauth=await verifyOwnerPassword(env,player,ownerAction.password,request);
    if(!reauth.ok) return json({error:reauth.error},reauth.status);
  }

  if(path==='/api/education/me'&&request.method==='GET') {
    const [owner,teacher,application,classes]=await Promise.all([
      isOwner(env,player.id),isTeacher(env,player.id),
      env.DB.prepare("SELECT status,created_at,decided_at FROM teacher_applications WHERE player_id=? ORDER BY created_at DESC LIMIT 1").bind(player.id).first(),
      studentClasses(env,player.id),
    ]);
    const ownerPending=owner ? await env.DB.prepare("SELECT COUNT(*) AS n FROM teacher_applications WHERE status='pending'").first() : null;
    return json({playerId:player.id,isOwner:Boolean(owner),isTeacher:Boolean(teacher),application:application||null,ownerPending:Number(ownerPending?.n||0),studentClasses:classes,teacherClasses:teacher?await teacherClasses(env,player.id):[]});
  }

  if(path==='/api/education/teacher-applications'&&request.method==='POST') {
    if(await isTeacher(env,player.id)) return json({error:'already_teacher'},409);
    let data;try{data=await body(request);}catch{return json({error:'invalid_request'},400);}
    const message=clean(data.message,500);
    const pending=await env.DB.prepare("SELECT id FROM teacher_applications WHERE player_id=? AND status='pending'").bind(player.id).first();
    if(pending) return json({error:'application_pending'},409);
    const declined=await env.DB.prepare("SELECT decided_at FROM teacher_applications WHERE player_id=? AND status='declined' ORDER BY decided_at DESC LIMIT 1").bind(player.id).first();
    if(declined?.decided_at&&Date.now()-Date.parse(declined.decided_at)<7*86400000) return json({error:'application_cooldown',retryAt:new Date(Date.parse(declined.decided_at)+7*86400000).toISOString()},429);
    const recent=await env.DB.prepare("SELECT COUNT(*) AS n FROM teacher_applications WHERE player_id=? AND created_at>strftime('%Y-%m-%dT%H:%M:%fZ','now','-30 days')").bind(player.id).first();
    if(Number(recent?.n||0)>=3) return json({error:'application_rate_limited'},429);
    const id=crypto.randomUUID();
    try {
      await env.DB.prepare('INSERT INTO teacher_applications (id,player_id,message) VALUES (?,?,?)').bind(id,player.id,message).run();
    } catch(e) { if(String(e?.message||'').includes('UNIQUE constraint failed')) return json({error:'application_pending'},409); throw e; }
    if(ctx?.waitUntil) ctx.waitUntil(notifyOwners(env).catch(()=>{}));
    return json({application:{id,status:'pending'}},201);
  }

  if(path==='/api/owner/owners'&&request.method==='GET') {
    if(!await isOwner(env,player.id)) return json({error:'owner_access_required'},403);
    const rows=(await env.DB.prepare(`SELECT o.player_id,o.granted_at,p.username,pp.settings_json
      FROM owner_roles o JOIN players p ON p.id=o.player_id
      LEFT JOIN player_progress pp ON pp.player_id=p.id
      ORDER BY o.granted_at ASC,p.username COLLATE NOCASE`).all()).results||[];
    return json({owners:rows.map(r=>{let settings={};try{settings=JSON.parse(r.settings_json||'{}')}catch{};return {id:r.player_id,username:r.username,displayName:clean(settings.name||r.username,30),grantedAt:r.granted_at,isCurrent:r.player_id===player.id};})});
  }

  if(path==='/api/owner/owners'&&request.method==='POST') {
    if(!await isOwner(env,player.id)) return json({error:'owner_access_required'},403);
    let data;try{data=await body(request);}catch{return json({error:'invalid_request'},400);}
    const username=clean(data.username,20).toLowerCase();
    if(!/^[a-z0-9_-]{3,20}$/.test(username)) return json({error:'username_invalid'},400);
    const target=await env.DB.prepare('SELECT id,username FROM players WHERE username=?').bind(username).first();
    if(!target) return json({error:'account_not_found'},404);
    if(await isOwner(env,target.id)) return json({error:'already_owner'},409);
    const topic='ta-te-owner-'+token(32).toLowerCase();
    await env.DB.batch([
      env.DB.prepare('INSERT INTO owner_roles (player_id,granted_by) VALUES (?,?)').bind(target.id,player.id),
      env.DB.prepare("INSERT INTO owner_role_audit (id,actor_player_id,target_player_id,action) VALUES (?,?,?,'granted')").bind(crypto.randomUUID(),player.id,target.id),
      env.DB.prepare('INSERT OR IGNORE INTO owner_notification_preferences (player_id,topic) VALUES (?,?)').bind(target.id,topic),
    ]);
    return json({ok:true,owner:{id:target.id,username:target.username}},201);
  }

  const ownerRevocation=path.match(/^\/api\/owner\/owners\/([a-f0-9-]{36})$/);
  if(ownerRevocation&&request.method==='POST') {
    if(!await isOwner(env,player.id)) return json({error:'owner_access_required'},403);
    let data;try{data=await body(request);}catch{return json({error:'invalid_request'},400);}
    if(data.action!=='revoke') return json({error:'owner_action_invalid'},400);
    const target=ownerRevocation[1];
    if(!await isOwner(env,target)) return json({error:'owner_not_found'},404);
    const result=await env.DB.batch([
      env.DB.prepare('DELETE FROM owner_roles WHERE player_id=? AND (SELECT COUNT(*) FROM owner_roles)>1').bind(target),
      env.DB.prepare("INSERT INTO owner_role_audit (id,actor_player_id,target_player_id,action) SELECT ?,?,?,'revoked' WHERE changes()>0").bind(crypto.randomUUID(),player.id,target),
    ]);
    if(!Number(result?.[0]?.meta?.changes||0)) return json({error:'last_owner_required'},409);
    return json({ok:true});
  }

  const deletionChallengeMatch=path.match(/^\/api\/owner\/accounts\/([a-f0-9-]{36})\/deletion-challenge$/);
  if(deletionChallengeMatch&&request.method==='POST') {
    if(request.headers.get('Origin')!==new URL(request.url).origin || request.headers.get('Sec-Fetch-Site')==='cross-site') return json({error:'origin_not_allowed'},403);
    if(!await isOwner(env,player.id)) return json({error:'owner_access_required'},403);
    const targetId=deletionChallengeMatch[1];
    if(targetId===player.id) return json({error:'cannot_delete_signed_in_owner'},409);
    const target=await env.DB.prepare('SELECT id,username FROM players WHERE id=?').bind(targetId).first();
    if(!target) return json({error:'account_not_found'},404);
    const targetIsOwner=Boolean(await isOwner(env,targetId));
    const ownerCount=await env.DB.prepare('SELECT COUNT(*) AS n FROM owner_roles').first();
    if(targetIsOwner&&Number(ownerCount?.n||0)<=1) return json({error:'last_owner_required'},409);
    const [classes,assignments,recordings,invites]=await Promise.all([
      env.DB.prepare('SELECT COUNT(*) AS n FROM classes WHERE created_by=?').bind(targetId).first(),
      env.DB.prepare('SELECT COUNT(*) AS n FROM class_assignments WHERE created_by=? OR class_id IN (SELECT id FROM classes WHERE created_by=?)').bind(targetId,targetId).first(),
      env.DB.prepare(`SELECT
        (SELECT COUNT(*) FROM student_recordings WHERE student_id=? OR class_id IN (SELECT id FROM classes WHERE created_by=?) OR assignment_id IN (SELECT id FROM class_assignments WHERE created_by=?))
        + (SELECT COUNT(*) FROM recording_upload_reservations WHERE student_id=? OR class_id IN (SELECT id FROM classes WHERE created_by=?) OR assignment_id IN (SELECT id FROM class_assignments WHERE created_by=?)) AS n`).bind(targetId,targetId,targetId,targetId,targetId,targetId).first(),
      env.DB.prepare('SELECT COUNT(*) AS n FROM class_teacher_invites WHERE invited_by=?').bind(targetId).first(),
    ]);
    await env.DB.prepare(`DELETE FROM owner_account_deletion_challenges WHERE expires_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now') OR actor_player_id=?`).bind(player.id).run();
    const challenge=token(32);
    const challengeHash=await digest(challenge);
    const expiresAt=new Date(Date.now()+10*60*1000).toISOString();
    await env.DB.prepare('INSERT INTO owner_account_deletion_challenges (token_hash,actor_player_id,target_player_id,target_username,expires_at) VALUES (?,?,?,?,?)')
      .bind(challengeHash,player.id,target.id,target.username,expiresAt).run();
    return json({challenge,expiresAt,target:{id:target.id,username:target.username,isOwner:targetIsOwner},impact:{
      classes:Number(classes?.n||0),assignments:Number(assignments?.n||0),recordings:Number(recordings?.n||0),invitations:Number(invites?.n||0)
    }},201);
  }

  if(path==='/api/owner/accounts/delete'&&request.method==='POST') {
    if(request.headers.get('Origin')!==new URL(request.url).origin || request.headers.get('Sec-Fetch-Site')==='cross-site') return json({error:'origin_not_allowed'},403);
    if(!await isOwner(env,player.id)) return json({error:'owner_access_required'},403);
    let data;try{data=await body(request);}catch{return json({error:'invalid_request'},400);}
    const challenge=String(data.challenge||'');
    const username=String(data.username||'');
    if(!/^[A-HJ-NP-Z2-9]{32}$/.test(challenge)||username.length<3||username.length>20) return json({error:'deletion_confirmation_invalid'},400);
    const challengeHash=await digest(challenge);
    const pending=await env.DB.prepare(`SELECT token_hash,target_player_id,target_username FROM owner_account_deletion_challenges
      WHERE token_hash=? AND actor_player_id=? AND expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')`).bind(challengeHash,player.id).first();
    if(!pending) return json({error:'deletion_challenge_expired'},410);
    if(username!==pending.target_username) return json({error:'deletion_username_mismatch'},400);
    const target=await env.DB.prepare('SELECT id,username FROM players WHERE id=?').bind(pending.target_player_id).first();
    if(!target||target.username!==pending.target_username) return json({error:'account_not_found'},404);
    if(target.id===player.id) return json({error:'cannot_delete_signed_in_owner'},409);
    const targetIsOwner=Boolean(await isOwner(env,target.id));
    const ownerCount=await env.DB.prepare('SELECT COUNT(*) AS n FROM owner_roles').first();
    if(targetIsOwner&&Number(ownerCount?.n||0)<=1) return json({error:'last_owner_required'},409);
    const recordings=(await env.DB.prepare(`SELECT storage_path FROM student_recordings
      WHERE student_id=? OR class_id IN (SELECT id FROM classes WHERE created_by=?)
      OR assignment_id IN (SELECT id FROM class_assignments WHERE created_by=?)
      UNION ALL
      SELECT storage_path FROM recording_upload_reservations
      WHERE student_id=? OR class_id IN (SELECT id FROM classes WHERE created_by=?)
      OR assignment_id IN (SELECT id FROM class_assignments WHERE created_by=?)
      ORDER BY storage_path`)
      .bind(target.id,target.id,target.id,target.id,target.id,target.id).all()).results||[];
    try {
      for(const recording of recordings) await recordingDeleter(env,recording.storage_path);
    } catch(error) {
      console.warn('Owner account deletion stopped during recording cleanup',{errorName:error instanceof Error?error.name:'UnknownError'});
      return json({error:'recording_cleanup_failed'},503);
    }
    try {
      await env.DB.batch([
        env.DB.prepare('DELETE FROM class_teacher_invites WHERE invited_by=?').bind(target.id),
        env.DB.prepare('DELETE FROM owner_role_audit WHERE actor_player_id=? OR target_player_id=?').bind(target.id,target.id),
        env.DB.prepare(`DELETE FROM recording_upload_reservations WHERE student_id=? OR class_id IN (SELECT id FROM classes WHERE created_by=?) OR assignment_id IN (SELECT id FROM class_assignments WHERE created_by=?)`).bind(target.id,target.id,target.id),
        env.DB.prepare('DELETE FROM classes WHERE created_by=?').bind(target.id),
        env.DB.prepare('DELETE FROM class_assignments WHERE created_by=?').bind(target.id),
        env.DB.prepare('DELETE FROM owner_account_deletion_challenges WHERE target_player_id=? OR token_hash=?').bind(target.id,challengeHash),
        env.DB.prepare('DELETE FROM players WHERE id=?').bind(target.id),
      ]);
    } catch(error) {
      console.error('Owner account deletion database cleanup failed',{errorName:error instanceof Error?error.name:'UnknownError'});
      return json({error:'account_deletion_failed'},503);
    }
    return json({ok:true,deletedUsername:target.username,recordingsDeleted:recordings.length});
  }

  if(path==='/api/owner/email-test'&&request.method==='POST') {
    if(request.headers.get('Origin')!==new URL(request.url).origin || request.headers.get('Sec-Fetch-Site')==='cross-site') return json({error:'origin_not_allowed'},403);
    if(!await isOwner(env,player.id)) return json({error:'owner_access_required'},403);
    if(!env.EMAIL_VAULT_KEY) return json({error:'email_security_unavailable'},503);
    if(!isGmailConfigured(env)) return json({error:'email_service_unavailable'},503);
    if(!player.email || !player.email_verified) return json({error:'verified_email_required'},409);
    if(!await allowRateLimitedAction(env,request,'EMAIL_TEST_LIMITER','owner-email-test','owner-email-test:'+player.id)) return json({error:'rate_limited'},429);
    try {
      const result=await emailSender(env,{
        to:player.email,
        subject:'Ta-Te email delivery test',
        text:'This is a test message from Ta-Te. Your configured Gmail email-delivery connection is working.',
      });
      if(!result?.sent) return json({error:'email_test_failed'},503);
      return json({ok:true});
    } catch(error) {
      console.warn('Owner email test failed',{errorName:error instanceof Error?error.name:'UnknownError'});
      return json({error:'email_test_failed'},503);
    }
  }

  if(path==='/api/owner/email-status'&&request.method==='GET') {
    if(!await isOwner(env,player.id)) return json({error:'owner_access_required'},403);
    const recipientRow=await env.DB.prepare('SELECT id,email,email_ciphertext,email_lookup_hash,email_verified FROM players WHERE id=?').bind(player.id).first();
    const recipient=await playerEmail(env,recipientRow);
    return json({
      configured:isGmailConfigured(env),
      emailVaultConfigured:Boolean(env.EMAIL_VAULT_KEY),
      sender:env.GMAIL_FROM||null,
      recipient:recipient||null,
      recipientVerified:Boolean(recipientRow?.email_verified),
    });
  }

  if(path==='/api/owner/overview'&&request.method==='GET') {
    if(!await isOwner(env,player.id)) return json({error:'owner_access_required'},403);
    const [users,applications,classes,stageRows,stageEvents,assignmentEvents,userActivity,activeUserTimeline,accountCreationTimeline,assignmentSummary,recordingSummary,membershipSummary,emailVerification]=await Promise.all([
      env.DB.prepare(`SELECT p.id,p.username,pp.unlocked_stage,pp.rhythm_points,pp.settings_json,pp.updated_at,
        (SELECT COUNT(*) FROM planet_progress x WHERE x.player_id=p.id AND x.best_stars>0) AS completed_stages,
        (SELECT COALESCE(SUM(x.attempts),0) FROM planet_progress x WHERE x.player_id=p.id) AS total_attempts,
        (SELECT COALESCE(SUM(x.best_stars),0) FROM planet_progress x WHERE x.player_id=p.id) AS total_stars,
        (SELECT COUNT(*) FROM assignment_progress ap WHERE ap.student_id=p.id AND ap.completed_at IS NOT NULL) AS assignment_completions,
        (EXISTS(SELECT 1 FROM teacher_roles tr WHERE tr.player_id=p.id) OR EXISTS(SELECT 1 FROM owner_roles o WHERE o.player_id=p.id)) AS is_teacher,
        EXISTS(SELECT 1 FROM owner_roles o WHERE o.player_id=p.id) AS is_owner
        FROM players p LEFT JOIN player_progress pp ON pp.player_id=p.id ORDER BY p.username COLLATE NOCASE`).all(),
      env.DB.prepare(`SELECT a.id,a.player_id,a.message,a.created_at,p.username FROM teacher_applications a
        JOIN players p ON p.id=a.player_id WHERE a.status='pending' ORDER BY a.created_at ASC`).all(),
      env.DB.prepare('SELECT COUNT(*) AS n FROM classes').first(),
      env.DB.prepare('SELECT player_id,stage_id,best_stars,attempts,first_blessed_at,updated_at FROM planet_progress ORDER BY player_id,stage_id').all(),
      env.DB.prepare(`SELECT strftime('%Y-%m-%d',created_at) AS day,COUNT(*) AS n FROM stage_progress_events
        WHERE created_at>=strftime('%Y-%m-%dT%H:%M:%fZ','now','-29 days') GROUP BY day ORDER BY day`).all(),
      env.DB.prepare(`SELECT strftime('%Y-%m-%d',created_at) AS day,COUNT(*) AS n FROM assignment_attempts
        WHERE successful=1 AND created_at>=strftime('%Y-%m-%dT%H:%M:%fZ','now','-29 days') GROUP BY day ORDER BY day`).all(),
      env.DB.prepare(`SELECT player_id,COUNT(*) AS activity_count,MAX(created_at) AS last_activity FROM (
        SELECT player_id,created_at FROM stage_progress_events
        UNION ALL
        SELECT student_id AS player_id,created_at FROM assignment_attempts
      ) GROUP BY player_id`).all(),
      env.DB.prepare(`SELECT day,COUNT(DISTINCT player_id) AS active_users FROM (
        SELECT strftime('%Y-%m-%d',created_at) AS day,player_id FROM stage_progress_events
          WHERE created_at>=strftime('%Y-%m-%dT%H:%M:%fZ','now','-29 days')
        UNION ALL
        SELECT strftime('%Y-%m-%d',created_at) AS day,student_id AS player_id FROM assignment_attempts
          WHERE created_at>=strftime('%Y-%m-%dT%H:%M:%fZ','now','-29 days')
      ) GROUP BY day ORDER BY day`).all(),
      env.DB.prepare(`SELECT strftime('%Y-%m-%d',created_at) AS day,COUNT(*) AS n FROM players
        WHERE created_at>=strftime('%Y-%m-%dT%H:%M:%fZ','now','-29 days') GROUP BY day ORDER BY day`).all(),
      env.DB.prepare(`SELECT COUNT(*) AS attempts,COALESCE(SUM(successful),0) AS successful,
        COUNT(DISTINCT student_id) AS participating_students,COUNT(DISTINCT assignment_id) AS assignments
        FROM assignment_attempts`).first(),
      env.DB.prepare(`SELECT COUNT(*) AS recordings,COALESCE(SUM(size_bytes),0) AS total_bytes,
        SUM(CASE WHEN expires_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now','+7 days') THEN 1 ELSE 0 END) AS expiring_soon
        FROM student_recordings WHERE expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')`).first(),
      env.DB.prepare(`SELECT SUM(CASE WHEN status='active' THEN 1 ELSE 0 END) AS active_memberships,
        SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) AS pending_memberships,
        (SELECT COUNT(DISTINCT teacher_id) FROM class_teachers WHERE status='active') AS active_teachers
        FROM class_memberships`).first(),
      env.DB.prepare(`SELECT COUNT(*) AS total, SUM(CASE WHEN email_verified=1 THEN 1 ELSE 0 END) AS verified
        FROM players`).first(),
    ]);
    const rows=users.results||[],stageMap=new Map(),activityMap=new Map((userActivity.results||[]).map(x=>[x.player_id,{count:Number(x.activity_count)||0,lastActivity:x.last_activity||null}])),activeByDay=new Map((activeUserTimeline.results||[]).map(x=>[x.day,Number(x.active_users)||0]));
    for(const stage of stageRows.results||[]){if(!stageMap.has(stage.player_id))stageMap.set(stage.player_id,[]);stageMap.get(stage.player_id).push({stage:Number(stage.stage_id),bestStars:Number(stage.best_stars),attempts:Number(stage.attempts),firstBlessedAt:stage.first_blessed_at||null,updatedAt:stage.updated_at||null});}
    const trend=new Map();
    for(const row of stageEvents.results||[])trend.set(row.day,{day:row.day,stageCompletions:Number(row.n),successfulAssignmentRepetitions:0});
    for(const row of assignmentEvents.results||[]){const item=trend.get(row.day)||{day:row.day,stageCompletions:0,successfulAssignmentRepetitions:0};item.successfulAssignmentRepetitions=Number(row.n);trend.set(row.day,item);}
    const mappedUsers=rows.map(r=>{let s={};try{s=JSON.parse(r.settings_json||'{}')}catch{};return {id:r.id,username:r.username,displayName:clean(s.name||r.username,30),level:Math.min(8,Math.max(1,Number(s.level||1))),unlockedStage:Number(r.unlocked_stage||1),rhythmPoints:Number(r.rhythm_points||0),completedStages:Number(r.completed_stages||0),totalAttempts:Number(r.total_attempts||0),totalStars:Number(r.total_stars||0),assignmentCompletions:Number(r.assignment_completions||0),activityCount:activityMap.get(r.id)?.count||0,lastActivity:activityMap.get(r.id)?.lastActivity||r.updated_at||null,stageProgress:stageMap.get(r.id)||[],isTeacher:Boolean(r.is_teacher),isOwner:Boolean(r.is_owner),updatedAt:r.updated_at||null};});
    const levelDistribution=Array.from({length:8},(_,i)=>({level:i+1,students:mappedUsers.filter(u=>u.level===i+1).length}));
    const createdByDay=(accountCreationTimeline.results||[]).map(x=>({day:x.day,accounts:Number(x.n)||0}));
    return json({users:mappedUsers,applications:applications.results||[],classCount:Number(classes?.n||0),analytics:{
      levelDistribution,progressTimeline:[...trend.values()].sort((a,b)=>a.day.localeCompare(b.day)),
      activeUserTimeline:[...activeByDay.entries()].map(([day,activeUsers])=>({day,activeUsers})).sort((a,b)=>a.day.localeCompare(b.day)),
      accountCreationTimeline:createdByDay,activeUsers30d:mappedUsers.filter(u=>u.activityCount>0&&u.lastActivity&&Date.parse(u.lastActivity)>=Date.now()-30*86400000).length,
      assignmentSummary:{attempts:Number(assignmentSummary?.attempts||0),successful:Number(assignmentSummary?.successful||0),participatingStudents:Number(assignmentSummary?.participating_students||0),assignments:Number(assignmentSummary?.assignments||0)},
      recordingSummary:{recordings:Number(recordingSummary?.recordings||0),totalBytes:Number(recordingSummary?.total_bytes||0),expiringSoon:Number(recordingSummary?.expiring_soon||0)},
      membershipSummary:{activeMemberships:Number(membershipSummary?.active_memberships||0),pendingMemberships:Number(membershipSummary?.pending_memberships||0),activeTeachers:Number(membershipSummary?.active_teachers||0)},
      emailVerification:{total:Number(emailVerification?.total||0),verified:Number(emailVerification?.verified||0)}
    }});
  }


  const recordingUploadMatch=path.match(/^\/api\/assignments\/([a-f0-9-]{36})\/recordings$/);
  if(recordingUploadMatch&&request.method==='POST') {
    if(!env.SUPABASE_URL||!env.SUPABASE_SECRET_KEY) return json({error:'recording_storage_not_configured'},503);
    const assignmentId=recordingUploadMatch[1];
    const assignment=await env.DB.prepare("SELECT a.id,a.class_id FROM class_assignments a JOIN class_memberships m ON m.class_id=a.class_id WHERE a.id=? AND a.active=1 AND m.student_id=? AND m.status='active'")
      .bind(assignmentId,player.id).first();
    if(!assignment) return json({error:'class_access_required'},403);
    const mimeType=String(request.headers.get('Content-Type')||'').toLowerCase().trim();
    const allowedTypes=new Set(['audio/webm','audio/webm;codecs=opus','audio/mp4','audio/ogg','audio/wav','audio/mpeg']);
    if(!allowedTypes.has(mimeType)) return json({error:'recording_type_not_allowed'},415);

    const maxFileBytes=recordingLimit(env.RECORDING_MAX_FILE_BYTES,DEFAULT_RECORDING_MAX_FILE_BYTES);
    let bytes;
    try { bytes=await readBoundedRecording(request,maxFileBytes); }
    catch(error) {
      return json({error:error?.message==='too_large'?'recording_too_large':'recording_upload_invalid'},error?.message==='too_large'?413:400);
    }
    const totalQuota=recordingLimit(env.RECORDING_TOTAL_QUOTA_BYTES,DEFAULT_RECORDING_TOTAL_QUOTA_BYTES);
    const studentQuota=recordingLimit(env.RECORDING_STUDENT_QUOTA_BYTES,DEFAULT_RECORDING_STUDENT_QUOTA_BYTES);
    const dailyLimit=recordingLimit(env.RECORDING_DAILY_UPLOAD_LIMIT,DEFAULT_RECORDING_DAILY_UPLOAD_LIMIT);
    const extension=({'audio/webm':'webm','audio/webm;codecs=opus':'webm','audio/mp4':'m4a','audio/ogg':'ogg','audio/wav':'wav','audio/mpeg':'mp3'})[mimeType];
    const id=crypto.randomUUID();
    const storagePath=[assignment.class_id,assignmentId,player.id,id+'.'+extension].join('/');
    const expiresAt=new Date(Date.now()+30*86400000).toISOString();
    const reservationExpiresAt=new Date(Date.now()+6*60*60*1000).toISOString();
    const now=new Date().toISOString();
    const dayAgo=new Date(Date.now()-86400000).toISOString();

    // One conditional INSERT is the quota gate. D1 serializes the statement, so
    // concurrent uploads cannot both reserve the same remaining capacity.
    let reservation;
    try {
      reservation=await env.DB.prepare(`INSERT INTO recording_upload_reservations
        (id,student_id,assignment_id,class_id,storage_path,size_bytes,expires_at)
        SELECT ?,?,?,?,?,?,?
        WHERE
          COALESCE((SELECT SUM(size_bytes) FROM student_recordings WHERE expires_at>?),0)
            + COALESCE((SELECT SUM(size_bytes) FROM recording_upload_reservations),0) + ? <= ?
          AND COALESCE((SELECT SUM(size_bytes) FROM student_recordings WHERE student_id=? AND expires_at>?),0)
            + COALESCE((SELECT SUM(size_bytes) FROM recording_upload_reservations WHERE student_id=?),0) + ? <= ?
          AND COALESCE((SELECT COUNT(*) FROM student_recordings WHERE student_id=? AND created_at>?),0)
            + COALESCE((SELECT COUNT(*) FROM recording_upload_reservations WHERE student_id=? AND created_at>?),0) < ?`)
        .bind(id,player.id,assignmentId,assignment.class_id,storagePath,bytes.byteLength,reservationExpiresAt,
          now,bytes.byteLength,totalQuota,
          player.id,now,player.id,bytes.byteLength,studentQuota,
          player.id,dayAgo,player.id,dayAgo,dailyLimit).run();
    } catch {
      return json({error:'recording_quota_unavailable'},503);
    }
    if(!Number(reservation.meta?.changes||0)) {
      return json({error:'recording_quota_exceeded'},429,{'Retry-After':'3600'});
    }

    let storageUploaded=false;
    try {
      await uploadStudentRecording(env,storagePath,bytes,mimeType);
      storageUploaded=true;
      const finalized=await env.DB.batch([
        env.DB.prepare(`INSERT INTO student_recordings
          (id,assignment_id,class_id,student_id,storage_path,mime_type,size_bytes,expires_at)
          SELECT ?,?,?,?,?,?,?,?
          WHERE EXISTS (SELECT 1 FROM recording_upload_reservations WHERE id=? AND student_id=?)`)
          .bind(id,assignmentId,assignment.class_id,player.id,storagePath,mimeType,bytes.byteLength,expiresAt,id,player.id),
        env.DB.prepare('DELETE FROM recording_upload_reservations WHERE id=? AND student_id=?').bind(id,player.id),
      ]);
      if(!Number(finalized?.[0]?.meta?.changes||0)) {
        try { await deleteStudentRecording(env,storagePath); } catch { /* Reservation remains for scheduled cleanup. */ }
        return json({error:'recording_reservation_expired'},409);
      }
    } catch {
      if(storageUploaded) {
        try {
          await deleteStudentRecording(env,storagePath);
          await env.DB.prepare('DELETE FROM recording_upload_reservations WHERE id=? AND student_id=?').bind(id,player.id).run();
        } catch { /* Keep the reservation so the scheduled cleanup retries and quota remains accounted for. */ }
      } else {
        try {
          await deleteStudentRecording(env,storagePath);
          await env.DB.prepare('DELETE FROM recording_upload_reservations WHERE id=? AND student_id=?').bind(id,player.id).run();
        } catch { /* Keep the reservation for scheduled cleanup. */ }
      }
      return json({error:'recording_storage_upload_failed'},502);
    }

    const teachers=await env.DB.prepare("SELECT teacher_id FROM class_teachers WHERE class_id=? AND status='active'").bind(assignment.class_id).all();
    if(ctx?.waitUntil) ctx.waitUntil(sendPushToPlayers(env,(teachers.results||[]).map(x=>x.teacher_id),{title:'Ta-Te: new student recording',body:'A student submitted a recording for an assignment.',url:'/education.html',tag:'recording-'+id}).catch(()=>{}));
    return json({ok:true,recording:{id,expiresAt}},201);
  }

  const classRecordingsMatch=path.match(/^\/api\/classes\/([a-f0-9-]{36})\/recordings$/);
  if(classRecordingsMatch&&request.method==='GET') {
    const classId=classRecordingsMatch[1];
    if(!await canTeachClass(env,classId,player.id)&&!await isOwner(env,player.id)) return json({error:'teacher_access_required'},403);
    const rows=await env.DB.prepare(`SELECT r.id,r.mime_type,r.size_bytes,r.created_at,r.expires_at,p.username,a.title AS assignment_title FROM student_recordings r JOIN players p ON p.id=r.student_id JOIN class_assignments a ON a.id=r.assignment_id WHERE r.class_id=? AND r.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now') ORDER BY r.created_at DESC LIMIT 100`).bind(classId).all();
    return json({recordings:rows.results||[]});
  }

  const recordingMatch=path.match(/^\/api\/recordings\/([a-f0-9-]{36})$/);
  if(recordingMatch&&request.method==='GET') {
    const row=await env.DB.prepare(`SELECT id,student_id,class_id,storage_path,mime_type FROM student_recordings WHERE id=? AND expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')`)
      .bind(recordingMatch[1]).first();
    if(!row) return json({error:'recording_not_found'},404);
    const permitted=row.student_id===player.id||await canTeachClass(env,row.class_id,player.id)||await isOwner(env,player.id);
    if(!permitted) return json({error:'recording_access_required'},403);
    try {
      const file=await getStudentRecording(env,row.storage_path);
      const extension=({'audio/webm':'webm','audio/webm;codecs=opus':'webm','audio/mp4':'m4a','audio/ogg':'ogg','audio/wav':'wav','audio/mpeg':'mp3'})[row.mime_type]||'audio';
      return new Response(file.body,{status:200,headers:{'Content-Type':row.mime_type,'Content-Disposition':'inline; filename="Ta-Te-recording.'+extension+'"','Cache-Control':'private, no-store'}});
    } catch {
      return json({error:'recording_unavailable'},502);
    }
  }

  const assignmentMatch=path.match(/^\/api\/assignments\/([a-f0-9-]{36})(?:\/(repetitions))?$/);
  if(assignmentMatch) {
    const assignmentId=assignmentMatch[1],sub=assignmentMatch[2]||'';
    const assignment=await env.DB.prepare(`SELECT a.id,a.class_id,a.title,a.instructions,a.meter,a.level,a.bars,a.bpm,a.pattern_json,a.target_successes,a.active,c.name AS class_name
      FROM class_assignments a JOIN classes c ON c.id=a.class_id WHERE a.id=?`).bind(assignmentId).first();
    if(!assignment||!assignment.active)return json({error:'assignment_not_found'},404);
    const membership=await env.DB.prepare("SELECT status FROM class_memberships WHERE class_id=? AND student_id=? AND status='active'").bind(assignment.class_id,player.id).first();
    if(!membership)return json({error:'class_access_required'},403);
    if(sub===''&&request.method==='GET') {
      const progress=await env.DB.prepare('SELECT successful_attempts,completed_at FROM assignment_progress WHERE assignment_id=? AND student_id=?').bind(assignmentId,player.id).first();
      return json({assignment:{id:assignment.id,classId:assignment.class_id,className:assignment.class_name,title:assignment.title,instructions:assignment.instructions,meter:assignment.meter,level:assignment.level,bars:assignment.bars,bpm:assignment.bpm,pattern:JSON.parse(assignment.pattern_json),targetSuccesses:assignment.target_successes,successfulAttempts:Number(progress?.successful_attempts||0),completedAt:progress?.completed_at||null}});
    }
    if(sub==='repetitions'&&request.method==='POST') {
      let data;try{data=await body(request);}catch{return json({error:'invalid_request'},400);}
      const attemptId=clean(data.attemptId,36),stars=Number(data.stars);
      if(!/^[a-f0-9-]{36}$/i.test(attemptId)||!Number.isInteger(stars)||stars<0||stars>3)return json({error:'attempt_invalid'},400);
      const recent=await env.DB.prepare("SELECT COUNT(*) AS n FROM assignment_attempts WHERE student_id=? AND created_at>strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 day')").bind(player.id).first();
      if(Number(recent?.n||0)>=40)return json({error:'attempt_rate_limited'},429);
      const duplicate=await env.DB.prepare('SELECT id FROM assignment_attempts WHERE id=?').bind(attemptId).first();
      if(duplicate)return json({error:'attempt_already_recorded'},409);
      const successful=stars>=2?1:0;
      const inserted=await env.DB.prepare('INSERT OR IGNORE INTO assignment_attempts (id,assignment_id,student_id,stars,successful) VALUES (?,?,?,?,?)').bind(attemptId,assignmentId,player.id,stars,successful).run();
      if(!Number(inserted.meta?.changes||0))return json({error:'attempt_already_recorded'},409);
      const totals=await env.DB.prepare('SELECT COUNT(*) AS n FROM assignment_attempts WHERE assignment_id=? AND student_id=? AND successful=1').bind(assignmentId,player.id).first();
      const count=Number(totals?.n||0),completed=count>=Number(assignment.target_successes);
      await env.DB.prepare(`INSERT INTO assignment_progress (assignment_id,student_id,successful_attempts,completed_at)
        VALUES (?,?,?,CASE WHEN ? THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') ELSE NULL END)
        ON CONFLICT(assignment_id,student_id) DO UPDATE SET
          successful_attempts=excluded.successful_attempts,
          completed_at=COALESCE(assignment_progress.completed_at,excluded.completed_at),
          updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')`).bind(assignmentId,player.id,count,completed?1:0).run();
      return json({successful:Boolean(successful),stars,successfulAttempts:count,targetSuccesses:Number(assignment.target_successes),completed});
    }
    return json({error:'not_found'},404);
  }

  const revokeTeacher=path.match(/^\/api\/owner\/teachers\/([a-f0-9-]{36})$/);
  if(revokeTeacher&&request.method==='POST') {
    if(!await isOwner(env,player.id))return json({error:'owner_access_required'},403);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM teacher_roles WHERE player_id=?').bind(revokeTeacher[1]),
      env.DB.prepare('DELETE FROM class_teachers WHERE teacher_id=?').bind(revokeTeacher[1]),
    ]);
    return json({ok:true});
  }

  const appDecision=path.match(/^\/api\/owner\/teacher-applications\/([a-f0-9-]{36})$/);
  if(appDecision&&request.method==='POST') {
    if(!await isOwner(env,player.id)) return json({error:'owner_access_required'},403);
    let data;try{data=await body(request);}catch{return json({error:'invalid_request'},400);}
    if(!['approve','decline'].includes(data.decision)) return json({error:'decision_invalid'},400);
    const app=await env.DB.prepare("SELECT id,player_id FROM teacher_applications WHERE id=? AND status='pending'").bind(appDecision[1]).first();
    if(!app) return json({error:'application_not_pending'},404);
    if(data.decision==='approve') {
      await env.DB.batch([
        env.DB.prepare('INSERT OR IGNORE INTO teacher_roles (player_id,granted_by) VALUES (?,?)').bind(app.player_id,player.id),
        env.DB.prepare("UPDATE teacher_applications SET status='approved',decided_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),decided_by=? WHERE id=? AND status='pending'").bind(player.id,app.id),
      ]);
    } else {
      await env.DB.prepare("UPDATE teacher_applications SET status='declined',decided_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),decided_by=? WHERE id=? AND status='pending'").bind(player.id,app.id).run();
    }
    return json({ok:true,decision:data.decision});
  }

  if(path==='/api/education/teacher-invitations'&&request.method==='GET') {
    if(!await isTeacher(env,player.id)) return json({error:'teacher_access_required'},403);
    const rows=await env.DB.prepare(`SELECT i.id,i.class_id,c.name AS class_name,p.username AS invited_by
      FROM class_teacher_invites i JOIN classes c ON c.id=i.class_id JOIN players p ON p.id=i.invited_by
      WHERE i.invited_teacher_id=? AND i.status='pending' ORDER BY i.created_at`).bind(player.id).all();
    return json({invitations:rows.results||[]});
  }
  const teacherInviteDecision=path.match(/^\/api\/education\/teacher-invitations\/([a-f0-9-]{36})$/);
  if(teacherInviteDecision&&request.method==='POST') {
    if(!await isTeacher(env,player.id)) return json({error:'teacher_access_required'},403);
    let data;try{data=await body(request);}catch{return json({error:'invalid_request'},400);}
    if(!['accept','decline'].includes(data.decision)) return json({error:'decision_invalid'},400);
    const invite=await env.DB.prepare("SELECT id,class_id,invited_by FROM class_teacher_invites WHERE id=? AND invited_teacher_id=? AND status='pending'").bind(teacherInviteDecision[1],player.id).first();
    if(!invite)return json({error:'invitation_not_pending'},404);
    if(data.decision==='accept') {
      await env.DB.batch([
        env.DB.prepare("INSERT OR IGNORE INTO class_teachers (class_id,teacher_id,status,invited_by) VALUES (?,?,'active',?)").bind(invite.class_id,player.id,invite.invited_by),
        env.DB.prepare("UPDATE class_teacher_invites SET status='accepted',decided_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='pending'").bind(invite.id),
      ]);
    } else {
      await env.DB.prepare("UPDATE class_teacher_invites SET status='declined',decided_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND status='pending'").bind(invite.id).run();
    }
    return json({ok:true,decision:data.decision});
  }

  if(path==='/api/classes'&&request.method==='GET') {
    if(await isTeacher(env,player.id)) return json({classes:await teacherClasses(env,player.id)});
    return json({classes:await studentClasses(env,player.id)});
  }
  if(path==='/api/classes'&&request.method==='POST') {
    if(!await isTeacher(env,player.id)) return json({error:'teacher_access_required'},403);
    let data;try{data=await body(request);}catch{return json({error:'invalid_request'},400);}
    const name=clean(data.name,60),description=clean(data.description,500);
    if(name.length<2) return json({error:'class_name_invalid'},400);
    const id=crypto.randomUUID(),code=token(8),hash=await digest(code);
    await env.DB.batch([
      env.DB.prepare('INSERT INTO classes (id,name,description,join_code_hash,created_by) VALUES (?,?,?,?,?)').bind(id,name,description,hash,player.id),
      env.DB.prepare("INSERT INTO class_teachers (class_id,teacher_id,status) VALUES (?,?,'active')").bind(id,player.id),
    ]);
    return json({class:{id,name,description,joinCode:code,isOpen:true,students:0,pending:0}},201);
  }

  const join=path==='/api/classes/join'&&request.method==='POST';
  if(join) {
    let data;try{data=await body(request);}catch{return json({error:'invalid_request'},400);}
    const code=clean(data.code,16).toUpperCase();
    if(!await allowRateLimitedAction(env,request,'CLASS_CODE_LIMITER','class-code-guess','class-code-guess:'+player.id)) return json({error:'join_request_rate_limited'},429,{'Retry-After':'120'});
    if(!/^[A-HJ-NP-Z2-9]{8}$/.test(code)) return json({error:'class_code_invalid'},400);
    const klass=await env.DB.prepare('SELECT id,name,is_open FROM classes WHERE join_code_hash=?').bind(await digest(code)).first();
    if(!klass||!klass.is_open) return json({error:'class_not_found_or_closed'},404);
    const existing=await env.DB.prepare("SELECT id,status FROM class_memberships WHERE class_id=? AND student_id=? AND status IN ('pending','active')").bind(klass.id,player.id).first();
    if(existing) return json({error:existing.status==='active'?'already_in_class':'join_request_pending'},409);
    const recent=await env.DB.prepare("SELECT COUNT(*) AS n FROM class_memberships WHERE student_id=? AND created_at>strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 day')").bind(player.id).first();
    if(Number(recent?.n||0)>=5) return json({error:'join_request_rate_limited'},429);
    const declined=await env.DB.prepare("SELECT decided_at FROM class_memberships WHERE class_id=? AND student_id=? AND status='declined' ORDER BY decided_at DESC LIMIT 1").bind(klass.id,player.id).first();
    if(declined?.decided_at&&Date.now()-Date.parse(declined.decided_at)<86400000) return json({error:'join_request_cooldown'},429);
    const id=crypto.randomUUID();
    try{await env.DB.prepare('INSERT INTO class_memberships (id,class_id,student_id) VALUES (?,?,?)').bind(id,klass.id,player.id).run();}
    catch(e){if(String(e?.message||'').includes('UNIQUE constraint failed')) return json({error:'join_request_pending'},409);throw e;}
    return json({request:{id,classId:klass.id,className:klass.name,status:'pending'}},201);
  }

  const classMatch=path.match(/^\/api\/classes\/([a-f0-9-]{36})(?:\/(.*))?$/);
  if(classMatch) {
    const classId=classMatch[1],sub=classMatch[2]||'';
    const teacher=await canTeachClass(env,classId,player.id);
    const member=await env.DB.prepare("SELECT status FROM class_memberships WHERE class_id=? AND student_id=? AND status IN ('active','pending')").bind(classId,player.id).first();
    if(sub===''&&request.method==='GET') {
      if(!teacher&&(!member||member.status!=='active')) return json({error:'class_access_required'},403);
      const klass=await classRow(env,classId);if(!klass)return json({error:'class_not_found'},404);
      const coTeachers=teacher?(await env.DB.prepare(`SELECT p.id,p.username FROM class_teachers t JOIN players p ON p.id=t.teacher_id WHERE t.class_id=? AND t.status='active' ORDER BY p.username`).bind(classId).all()).results||[]:[];
      const students=teacher?(await env.DB.prepare(`SELECT p.id,p.username,pp.unlocked_stage,pp.rhythm_points,pp.settings_json,pp.updated_at,
        (SELECT COUNT(*) FROM planet_progress x WHERE x.player_id=p.id AND x.best_stars>0) AS completed
        FROM class_memberships m JOIN players p ON p.id=m.student_id LEFT JOIN player_progress pp ON pp.player_id=p.id
        WHERE m.class_id=? AND m.status='active' ORDER BY p.username`).bind(classId).all()).results||[]:[];
      const pending=teacher?(await env.DB.prepare(`SELECT m.id,p.username,m.created_at FROM class_memberships m JOIN players p ON p.id=m.student_id
        WHERE m.class_id=? AND m.status='pending' ORDER BY m.created_at`).bind(classId).all()).results||[]:[];
      const assignments=(await env.DB.prepare(`SELECT a.id,a.title,a.instructions,a.meter,a.level,a.bars,a.bpm,a.pattern_json,a.target_successes,a.due_at,a.active,a.created_at,
        (SELECT COUNT(*) FROM assignment_progress ap WHERE ap.assignment_id=a.id AND ap.completed_at IS NOT NULL) AS completed_students
        FROM class_assignments a WHERE a.class_id=? ORDER BY a.created_at DESC`).bind(classId).all()).results||[];
       const assignmentProgress=(await env.DB.prepare(`SELECT a.id AS assignment_id,m.student_id,COALESCE(ap.successful_attempts,0) AS successful_attempts,ap.completed_at,p.username,pp.settings_json
        FROM class_assignments a JOIN class_memberships m ON m.class_id=a.class_id AND m.status='active'
        JOIN players p ON p.id=m.student_id LEFT JOIN player_progress pp ON pp.player_id=p.id
        LEFT JOIN assignment_progress ap ON ap.assignment_id=a.id AND ap.student_id=m.student_id
        WHERE a.class_id=?`).bind(classId).all()).results||[];
      const [classStageEvents,classAssignmentEvents,classStudentActivity,classAssignmentStats]=teacher?await Promise.all([
        env.DB.prepare(`SELECT strftime('%Y-%m-%d',e.created_at) AS day,COUNT(*) AS n FROM stage_progress_events e
          JOIN class_memberships m ON m.student_id=e.player_id AND m.class_id=? AND m.status='active'
          WHERE e.created_at>=strftime('%Y-%m-%dT%H:%M:%fZ','now','-29 days') GROUP BY day ORDER BY day`).bind(classId).all(),
        env.DB.prepare(`SELECT strftime('%Y-%m-%d',a.created_at) AS day,COUNT(*) AS n FROM assignment_attempts a
          JOIN class_assignments x ON x.id=a.assignment_id
          WHERE x.class_id=? AND a.successful=1 AND a.created_at>=strftime('%Y-%m-%dT%H:%M:%fZ','now','-29 days') GROUP BY day ORDER BY day`).bind(classId).all(),
        env.DB.prepare(`SELECT student_id,COUNT(*) AS activity_count,SUM(successful) AS successful_attempts,MAX(created_at) AS last_activity FROM (
          SELECT e.player_id AS student_id,e.created_at,0 AS successful FROM stage_progress_events e
            JOIN class_memberships m ON m.student_id=e.player_id AND m.class_id=? AND m.status='active'
          UNION ALL
          SELECT a.student_id,a.created_at,a.successful FROM assignment_attempts a
            JOIN class_assignments x ON x.id=a.assignment_id
            JOIN class_memberships m ON m.student_id=a.student_id AND m.class_id=x.class_id AND m.status='active'
          WHERE x.class_id=?
        ) GROUP BY student_id`).bind(classId,classId).all(),
        env.DB.prepare(`SELECT a.id AS assignment_id,COUNT(x.id) AS attempts,COALESCE(SUM(x.successful),0) AS successful,
          COUNT(DISTINCT x.student_id) AS participating_students
          FROM class_assignments a LEFT JOIN assignment_attempts x ON x.assignment_id=a.id
          WHERE a.class_id=? GROUP BY a.id`).bind(classId).all(),
      ]):[{results:[]},{results:[]},{results:[]},{results:[]}];
      const classTrend=new Map();
      for(const row of classStageEvents.results||[])classTrend.set(row.day,{day:row.day,stageCompletions:Number(row.n),successfulAssignmentRepetitions:0});
      for(const row of classAssignmentEvents.results||[]){const item=classTrend.get(row.day)||{day:row.day,stageCompletions:0,successfulAssignmentRepetitions:0};item.successfulAssignmentRepetitions=Number(row.n);classTrend.set(row.day,item);}
      const activityByStudent=new Map((classStudentActivity.results||[]).map(x=>[x.student_id,{activityCount:Number(x.activity_count)||0,successfulAttempts:Number(x.successful_attempts)||0,lastActivity:x.last_activity||null}]));
      const assignmentStatsById=new Map((classAssignmentStats.results||[]).map(x=>[x.assignment_id,{attempts:Number(x.attempts)||0,successfulAttempts:Number(x.successful)||0,participatingStudents:Number(x.participating_students)||0}]));
      const mappedStudents=students.map(s=>{let settings={};try{settings=JSON.parse(s.settings_json||'{}')}catch{};const activity=activityByStudent.get(s.id)||{};return {id:s.id,username:s.username,displayName:clean(settings.name||s.username,30),level:Math.min(8,Math.max(1,Number(settings.level||1))),unlockedStage:Number(s.unlocked_stage||1),rhythmPoints:Number(s.rhythm_points||0),completedStages:Number(s.completed||0),activityCount:activity.activityCount||0,successfulAttempts:activity.successfulAttempts||0,lastActivity:activity.lastActivity||s.updated_at||null};});
      const levelDistribution=Array.from({length:8},(_,i)=>({level:i+1,students:mappedStudents.filter(u=>u.level===i+1).length}));
      const classActivity=mappedStudents.reduce((a,s)=>({activeStudents30d:a.activeStudents30d+(s.lastActivity&&Date.parse(s.lastActivity)>=Date.now()-30*86400000?1:0),recordedLearningEvents:a.recordedLearningEvents+s.activityCount,successfulAssignmentAttempts:a.successfulAssignmentAttempts+s.successfulAttempts}),{activeStudents30d:0,recordedLearningEvents:0,successfulAssignmentAttempts:0});
      return json({class:{id:klass.id,name:klass.name,description:klass.description,isOpen:Boolean(klass.is_open),createdBy:klass.created_by},coTeachers,students:mappedStudents,pending,analytics:{levelDistribution,progressTimeline:[...classTrend.values()].sort((a,b)=>a.day.localeCompare(b.day)),...classActivity},assignments:assignments.map(a=>{const stats=assignmentStatsById.get(a.id)||{};return {...a,pattern:JSON.parse(a.pattern_json),active:Boolean(a.active),completedStudents:Number(a.completed_students||0),attempts:stats.attempts||0,successfulAttempts:stats.successfulAttempts||0,participatingStudents:stats.participatingStudents||0,progress:assignmentProgress.filter(p=>p.assignment_id===a.id).map(p=>{let settings={};try{settings=JSON.parse(p.settings_json||'{}')}catch{};return {username:p.username,displayName:clean(settings.name||p.username,30),successfulAttempts:Number(p.successful_attempts||0),completedAt:p.completed_at||null};})};})});
    }
    if(sub==='assignments'&&request.method==='GET') {
      if(!member||member.status!=='active')return json({error:'class_access_required'},403);
      const rows=(await env.DB.prepare(`SELECT a.id,a.title,a.instructions,a.meter,a.level,a.bars,a.bpm,a.pattern_json,a.target_successes,a.due_at,a.active,a.created_at,
        ap.successful_attempts,ap.completed_at FROM class_assignments a LEFT JOIN assignment_progress ap ON ap.assignment_id=a.id AND ap.student_id=?
        WHERE a.class_id=? AND a.active=1 ORDER BY a.created_at DESC`).bind(player.id,classId).all()).results||[];
      return json({assignments:rows.map(a=>({...a,pattern:JSON.parse(a.pattern_json),active:Boolean(a.active),successfulAttempts:Number(a.successful_attempts||0),completedAt:a.completed_at||null}))});
    }
    if(!teacher) return json({error:'class_teacher_required'},403);
    if(sub==='requests'&&request.method==='POST') {
      let data;try{data=await body(request);}catch{return json({error:'invalid_request'},400);}
      const id=clean(data.requestId,36),decision=data.decision;
      if(!['approve','decline'].includes(decision))return json({error:'decision_invalid'},400);
      const req=await env.DB.prepare("SELECT id,student_id FROM class_memberships WHERE id=? AND class_id=? AND status='pending'").bind(id,classId).first();
      if(!req)return json({error:'request_not_pending'},404);
      if(decision==='approve') await env.DB.prepare("UPDATE class_memberships SET status='active',decided_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(id).run();
      else await env.DB.prepare("UPDATE class_memberships SET status='declined',decided_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(id).run();
      return json({ok:true});
    }
    if(sub==='teachers'&&request.method==='POST') {
      let data;try{data=await body(request);}catch{return json({error:'invalid_request'},400);}
      const username=clean(data.username,20).toLowerCase();
      if(!/^[a-z0-9_-]{3,20}$/.test(username))return json({error:'username_invalid'},400);
      const target=await env.DB.prepare('SELECT id,username FROM players WHERE username=?').bind(username).first();
      if(!target)return json({error:'teacher_not_found'},404);
      if(target.id===player.id)return json({error:'cannot_invite_self'},400);
      if(!await isTeacher(env,target.id))return json({error:'account_not_teacher'},409);
      const existing=await env.DB.prepare("SELECT status FROM class_teachers WHERE class_id=? AND teacher_id=?").bind(classId,target.id).first();
      if(existing?.status==='active')return json({error:'already_class_teacher'},409);
      const id=crypto.randomUUID();
      try{await env.DB.prepare("INSERT INTO class_teacher_invites (id,class_id,invited_teacher_id,invited_by) VALUES (?,?,?,?)").bind(id,classId,target.id,player.id).run();}
      catch(e){if(String(e?.message||'').includes('UNIQUE constraint failed'))return json({error:'invitation_pending'},409);throw e;}
      return json({invitation:{id,username:target.username,status:'pending'}},201);
    }
    if(sub==='settings'&&request.method==='POST') {
      let data;try{data=await body(request);}catch{return json({error:'invalid_request'},400);}
      if(data.isOpen!==undefined) await env.DB.prepare('UPDATE classes SET is_open=? WHERE id=?').bind(data.isOpen?1:0,classId).run();
      return json({ok:true});
    }
    if(sub==='assignments'&&request.method==='POST') {
      let data;try{data=await body(request);}catch{return json({error:'invalid_request'},400);}
      const title=clean(data.title,100),instructions=clean(data.instructions,1000),meter=clean(data.meter,8);
      const level=Number(data.level),bars=Number(data.bars),bpm=Number(data.bpm),target=Number(data.targetSuccesses||3);
      if(title.length<2||!Number.isInteger(level)||level<1||level>8||![1,2,4].includes(bars)||!Number.isInteger(bpm)||bpm<40||bpm>180||!Number.isInteger(target)||target<1||target>20||!validPattern(data.pattern,meter,bars)) return json({error:'assignment_invalid'},400);
      const id=crypto.randomUUID();
      await env.DB.prepare('INSERT INTO class_assignments (id,class_id,created_by,title,instructions,meter,level,bars,bpm,pattern_json,target_successes,due_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
        .bind(id,classId,player.id,title,instructions,meter,level,bars,bpm,JSON.stringify(data.pattern),target,data.dueAt?clean(data.dueAt,32):null).run();
      const students=await env.DB.prepare("SELECT student_id FROM class_memberships WHERE class_id=? AND status='active'").bind(classId).all();
      if(ctx?.waitUntil) ctx.waitUntil(sendPushToPlayers(env,(students.results||[]).map(x=>x.student_id),{title:'Ta-Te: new assignment',body:title,url:'/#assignment/'+id,tag:'assignment-'+id}).catch(()=>{}));
      return json({assignment:{id,title,instructions,meter,level,bars,bpm,pattern:data.pattern,targetSuccesses:target}},201);
    }
    return json({error:'not_found'},404);
  }
  return json({error:'not_found'},404);
}
