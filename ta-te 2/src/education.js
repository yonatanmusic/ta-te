import { CELLS, METERS, barTicks } from '../public/js/rhythm.js';

const json = (data, status = 200, headers = {}) => Response.json(data, { status, headers });
const encoder = new TextEncoder();
const digest = async (value) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)))].map((b) => b.toString(16).padStart(2,'0')).join('');
const body = async (request) => {
  const length = Number(request.headers.get('Content-Length') || 0);
  if (length > 12000) throw new Error('too_large');
  return request.json();
};
const clean = (value, max=100) => String(value || '').trim().slice(0,max);
const token = (bytes=8) => {
  const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const values=new Uint8Array(bytes); crypto.getRandomValues(values);
  return [...values].map(v=>alphabet[v % alphabet.length]).join('');
};
async function ensureOwnerTopic(env, playerId) {
  let row=await env.DB.prepare('SELECT topic FROM owner_notification_preferences WHERE player_id=?').bind(playerId).first();
  if(row?.topic) return row.topic;
  const topic='ta-te-owner-'+token(32).toLowerCase();
  await env.DB.prepare('INSERT OR IGNORE INTO owner_notification_preferences (player_id,topic) VALUES (?,?)').bind(playerId,topic).run();
  row=await env.DB.prepare('SELECT topic FROM owner_notification_preferences WHERE player_id=?').bind(playerId).first();
  return row?.topic||topic;
}
export async function notifyOwners(env, send=fetch) {
  const result=await env.DB.prepare('SELECT player_id FROM owner_roles').all();
  await Promise.allSettled((result.results||[]).map(async ({player_id}) => {
    const topic=await ensureOwnerTopic(env,player_id);
    await send('https://ntfy.sh/'+encodeURIComponent(topic),{
      method:'POST',
      headers:{Title:'Ta-Te',Priority:'default',Tags:'bell',Click:'https://ta-te.netpage.workers.dev/education'},
      body:'A new teacher application is waiting for review. Open the Owner dashboard.',
    });
  }));
}
const cookieToken = (request) => {
  const item=(request.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-ta_te_session='));
  return item ? item.slice('__Host-ta_te_session='.length) : '';
};
async function playerFor(request,env) {
  const session=cookieToken(request);
  if(!/^[a-f0-9]{64}$/.test(session)) return null;
  return env.DB.prepare(`SELECT p.id,p.username,p.email,p.email_verified FROM sessions s
    JOIN players p ON p.id=s.player_id WHERE s.token_hash=? AND s.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')`)
    .bind(await digest(session)).first();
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
export async function handleEducationApi(request,env,ctx) {
  const path=new URL(request.url).pathname;
  if(!path.startsWith('/api/education')&&!path.startsWith('/api/owner')&&!path.startsWith('/api/classes')) return null;
  if(request.method!=='GET') {
    const origin=request.headers.get('Origin');
    if(origin&&origin!==new URL(request.url).origin) return json({error:'origin_not_allowed'},403);
  }
  const player=await playerFor(request,env);
  if(!player) return json({error:'not_signed_in'},401);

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
    if(ctx?.waitUntil) ctx.waitUntil(notifyOwners(env,ctx.ntfyFetch||fetch).catch(()=>{}));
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

  if(path==='/api/owner/notifications'&&request.method==='GET') {
    if(!await isOwner(env,player.id)) return json({error:'owner_access_required'},403);
    const topic=await ensureOwnerTopic(env,player.id);
    return json({topic,subscribeUrl:'https://ntfy.sh/'+encodeURIComponent(topic)});
  }

  if(path==='/api/owner/overview'&&request.method==='GET') {
    if(!await isOwner(env,player.id)) return json({error:'owner_access_required'},403);
    const [users,applications,classes]=await Promise.all([
      env.DB.prepare(`SELECT p.id,p.username,p.email,p.email_verified,pp.unlocked_stage,pp.rhythm_points,pp.settings_json,pp.updated_at,
        (SELECT COUNT(*) FROM planet_progress x WHERE x.player_id=p.id AND x.best_stars>0) AS completed_stages,
        (EXISTS(SELECT 1 FROM teacher_roles tr WHERE tr.player_id=p.id) OR EXISTS(SELECT 1 FROM owner_roles o WHERE o.player_id=p.id)) AS is_teacher,
        EXISTS(SELECT 1 FROM owner_roles o WHERE o.player_id=p.id) AS is_owner
        FROM players p LEFT JOIN player_progress pp ON pp.player_id=p.id ORDER BY p.username COLLATE NOCASE`).all(),
      env.DB.prepare(`SELECT a.id,a.player_id,a.message,a.created_at,p.username FROM teacher_applications a
        JOIN players p ON p.id=a.player_id WHERE a.status='pending' ORDER BY a.created_at ASC`).all(),
      env.DB.prepare('SELECT COUNT(*) AS n FROM classes').first(),
    ]);
    const rows=users.results||[];
    return json({users:rows.map(r=>{let s={};try{s=JSON.parse(r.settings_json||'{}')}catch{};return {id:r.id,username:r.username,displayName:clean(s.name||r.username,30),level:Number(s.level||r.unlocked_stage||1),unlockedStage:Number(r.unlocked_stage||1),rhythmPoints:Number(r.rhythm_points||0),completedStages:Number(r.completed_stages||0),isTeacher:Boolean(r.is_teacher),isOwner:Boolean(r.is_owner),updatedAt:r.updated_at||null};}),applications:applications.results||[],classCount:Number(classes?.n||0)});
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
      const students=teacher?(await env.DB.prepare(`SELECT p.id,p.username,pp.unlocked_stage,pp.rhythm_points,pp.settings_json,
        (SELECT COUNT(*) FROM planet_progress x WHERE x.player_id=p.id AND x.best_stars>0) AS completed
        FROM class_memberships m JOIN players p ON p.id=m.student_id LEFT JOIN player_progress pp ON pp.player_id=p.id
        WHERE m.class_id=? AND m.status='active' ORDER BY p.username`).bind(classId).all()).results||[]:[];
      const pending=teacher?(await env.DB.prepare(`SELECT m.id,p.username,m.created_at FROM class_memberships m JOIN players p ON p.id=m.student_id
        WHERE m.class_id=? AND m.status='pending' ORDER BY m.created_at`).bind(classId).all()).results||[]:[];
      const assignments=(await env.DB.prepare("SELECT id,title,instructions,meter,level,bars,bpm,pattern_json,target_successes,due_at,active,created_at FROM class_assignments WHERE class_id=? ORDER BY created_at DESC").bind(classId).all()).results||[];
      return json({class:{id:klass.id,name:klass.name,description:klass.description,isOpen:Boolean(klass.is_open),createdBy:klass.created_by},coTeachers,students:students.map(s=>{let settings={};try{settings=JSON.parse(s.settings_json||'{}')}catch{};return {id:s.id,username:s.username,displayName:clean(settings.name||s.username,30),level:Number(settings.level||s.unlocked_stage||1),unlockedStage:Number(s.unlocked_stage||1),rhythmPoints:Number(s.rhythm_points||0),completedStages:Number(s.completed||0)}}),pending,assignments:assignments.map(a=>({...a,pattern:JSON.parse(a.pattern_json),active:Boolean(a.active)}))});
    }
    if(sub==='assignments'&&request.method==='GET') {
      if(!member||member.status!=='active')return json({error:'class_access_required'},403);
      const rows=(await env.DB.prepare("SELECT id,title,instructions,meter,level,bars,bpm,pattern_json,target_successes,due_at,active,created_at FROM class_assignments WHERE class_id=? AND active=1 ORDER BY created_at DESC").bind(classId).all()).results||[];
      return json({assignments:rows.map(a=>({...a,pattern:JSON.parse(a.pattern_json),active:Boolean(a.active)}))});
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
      return json({assignment:{id,title,instructions,meter,level,bars,bpm,pattern:data.pattern,targetSuccesses:target}},201);
    }
    return json({error:'not_found'},404);
  }
  return json({error:'not_found'},404);
}
