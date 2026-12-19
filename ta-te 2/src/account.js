import { sendEmail, isEmailConfigured } from './email.js';
import { decryptEmail, emailLookupHash, encryptEmail, playerEmail, prepareLegacyEmailBatch, verifyLegacyEmailVault, finalizeLegacyEmailVault } from './email-vault.js';

const SESSION_DAYS = 30;
// Cloudflare Workers Web Crypto rejects PBKDF2 derivations above 100,000 iterations.
// Keep this at the runtime-supported ceiling so registration and login use the same parameters.
const PBKDF2_ITERATIONS = 100000;
const SHOP_ITEMS = [
  { id: 'cup_mint', type: 'color', cost: 80 },
  { id: 'cup_lavender', type: 'color', cost: 120 },
  { id: 'cup_solar', type: 'color', cost: 150 },
  { id: 'cup_ocean', type: 'color', cost: 180 },
  { id: 'cup_rose', type: 'color', cost: 110 },
  { id: 'cup_sky', type: 'color', cost: 110 },
  { id: 'cup_peach', type: 'color', cost: 110 },
  { id: 'cup_plum', type: 'color', cost: 140 },
  { id: 'cup_berry', type: 'color', cost: 140 },
  { id: 'cup_sage', type: 'color', cost: 140 },
  { id: 'cup_cream', type: 'color', cost: 160 },
  { id: 'cup_midnight', type: 'color', cost: 180 },
  { id: 'acc_star', type: 'accessory', cost: 90 },
  { id: 'acc_bow', type: 'accessory', cost: 100 },
  { id: 'acc_leaf', type: 'accessory', cost: 110 },
  { id: 'acc_crown', type: 'accessory', cost: 220 },
  { id: 'acc_glasses', type: 'accessory', cost: 150 },
  { id: 'acc_flower', type: 'accessory', cost: 130 },
  { id: 'acc_halo', type: 'accessory', cost: 190 },
  { id: 'acc_satellite', type: 'accessory', cost: 170 },
];
const encoder = new TextEncoder();
const json = (data, status = 200, headers = {}) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store', ...headers } });
const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const randomToken = (bytes = 32) => {
  const value = new Uint8Array(bytes);
  crypto.getRandomValues(value);
  return hex(value);
};
const digest = async (value) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value))));
const passwordHash = async (password, salt, onStage = () => {}) => {
  onStage('password_key_import');
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );
  onStage('password_key_derivation');
  const bits = await crypto.subtle.deriveBits({
    name: 'PBKDF2',
    hash: 'SHA-256',
    salt: encoder.encode(salt),
    iterations: PBKDF2_ITERATIONS,
  }, key, 256);
  return hex(new Uint8Array(bits));
};
const safeEqual = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
};
const cookieToken = (request) => {
  const cookie = request.headers.get('Cookie') || '';
  const found = cookie.split(';').map((part) => part.trim()).find((part) => part.startsWith('__Host-ta_te_session='));
  return found ? found.slice('__Host-ta_te_session='.length) : '';
};
const sessionCookie = (token) => `__Host-ta_te_session=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}`;
const clearCookie = '__Host-ta_te_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0';
const sameOrigin = (request) => {
  const origin = request.headers.get('Origin');
  return !origin || origin === new URL(request.url).origin;
};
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
const cleanName = (value) => String(value || '').trim().toLowerCase();
const validName = (value) => /^[a-z0-9_-]{3,20}$/.test(value);
export const validEmail = (value) => !value || (value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value));
const result = (r) => r?.results || [];

async function currentPlayer(request, env) {
  const token = cookieToken(request);
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const row = await env.DB.prepare(`SELECT p.id, p.username, p.email, p.email_ciphertext, p.email_lookup_hash, p.email_verified
    FROM sessions s JOIN players p ON p.id = s.player_id
    WHERE s.token_hash = ? AND s.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ','now')`).bind(await digest(token)).first();
  return row ? { ...row, email: await playerEmail(env, row) } : null;
}


async function createEmailChallenge(env, player, purpose, origin) {
  if (!isEmailConfigured(env)) {
    return { sent: false, reason: 'not_configured' };
  }
  if (!env.EMAIL_VAULT_KEY) return { sent: false, reason: 'email_security_unavailable' };
  if (!player?.email || !validEmail(player.email)) return { sent: false, reason: 'email_missing' };
  const maxAge = purpose === 'verify' ? 24 * 60 * 60 * 1000 : 30 * 60 * 1000;
  const recent = await env.DB.prepare(`SELECT COUNT(*) AS n FROM email_challenges
    WHERE player_id=? AND purpose=? AND created_at>strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 day')`).bind(player.id,purpose).first();
  if (Number(recent?.n||0) >= 3) return { sent: false, reason: 'rate_limited' };
  const token = randomToken(32);
  const tokenHash = await digest(token);
  const expires = new Date(Date.now()+maxAge).toISOString();
  const emailCiphertext = await encryptEmail(env, player.email, 'email_challenges:' + tokenHash);
  const emailHash = await emailLookupHash(env, player.email);
  await env.DB.batch([
    env.DB.prepare("UPDATE email_challenges SET expires_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE player_id=? AND purpose=? AND expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(player.id,purpose),
    env.DB.prepare('INSERT INTO email_challenges (token_hash,player_id,email,purpose,expires_at,email_ciphertext,email_lookup_hash,email_key_version) VALUES (?,?,NULL,?,?,?,?,1)')
      .bind(tokenHash,player.id,purpose,expires,emailCiphertext,emailHash),
  ]);
  const link = purpose === 'verify'
    ? origin + '/?verify=' + encodeURIComponent(token) + '#account'
    : origin + '/?reset=' + encodeURIComponent(token) + '#account';
  const subject = purpose === 'verify' ? 'Confirm your Ta-Te email address' : 'Reset your Ta-Te password';
  const message = purpose === 'verify'
    ? [
        'Hello ' + player.username + ',',
        '',
        'You asked to use this email address with your Ta-Te account.',
        'To confirm that you can receive account messages, open the link below:',
        '',
        link,
        '',
        'This one-time link expires in 24 hours.',
        '',
        'If you did not create a Ta-Te account or add this email address, you can ignore this message. Your account will not be changed unless the link is opened.',
        '',
        'Ta-Te',
        origin,
      ].join('\n')
    : 'Hello ' + player.username + ',\n\nA password reset was requested for your Ta-Te account. Choose a new password here:\n' + link + '\n\nThis link expires in 30 minutes. If you did not request this, you can ignore this message.';
  const result = await sendEmail(env,{to:player.email,subject,text:message});
  return result.sent ? {sent:true} : result;
}

async function startSession(request, env, playerId) {
  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString();
  await env.DB.prepare('INSERT INTO sessions (token_hash, player_id, expires_at) VALUES (?, ?, ?)')
    .bind(await digest(token), playerId, expires).run();
  return sessionCookie(token);
}

async function clearLoginAttempts(env, request, identifier) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const key = await digest(`${ip}| ${identifier}`);
  await env.DB.prepare('DELETE FROM login_attempts WHERE attempt_key = ?').bind(key).run();
}

const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
const RATE_LIMIT_MAX_FAILURES = 10;
const RATE_LIMIT_COOLDOWN_MS = 2 * 60 * 1000;

function rateLimitClientKey(env, request) {
  if (env.TESTING === '1') {
    return request.headers.get('X-Test-Client') || request.headers.get('CF-Connecting-IP') || 'test-client';
  }
  return request.headers.get('CF-Connecting-IP') || 'unknown';
}

async function loginAttemptKey(request, identifier, env) {
  const ip = rateLimitClientKey(env, request);
  return digest(`${ip}| ${identifier}`);
}

async function isRateLimited(env, request, identifier) {
  const key = await loginAttemptKey(request, identifier, env);
  const row = await env.DB.prepare('SELECT blocked_until FROM login_attempts WHERE attempt_key = ?').bind(key).first();
  return Boolean(row?.blocked_until && Date.parse(row.blocked_until) > Date.now());
}

async function recordFailedAttempt(env, request, identifier) {
  const key = await loginAttemptKey(request, identifier, env);
  const now = Date.now();
  const row = await env.DB.prepare('SELECT attempts, window_started_at, blocked_until FROM login_attempts WHERE attempt_key = ?').bind(key).first();
  if (row?.blocked_until && Date.parse(row.blocked_until) > now) return false;
  // Once the short cooldown expires, begin a fresh window instead of immediately
  // re-locking the account because the old 15-minute window is still active.
  const cooldownExpired = Boolean(row?.blocked_until && Date.parse(row.blocked_until) <= now);
  const inWindow = !cooldownExpired && row && now - Date.parse(row.window_started_at) < RATE_LIMIT_WINDOW_MS;
  const attempts = inWindow ? Number(row.attempts) + 1 : 1;
  const blocked = attempts >= RATE_LIMIT_MAX_FAILURES ? new Date(now + RATE_LIMIT_COOLDOWN_MS).toISOString() : null;
  await env.DB.prepare(`INSERT INTO login_attempts (attempt_key, attempts, window_started_at, blocked_until)
    VALUES (?, ?, ?, ?) ON CONFLICT(attempt_key) DO UPDATE SET attempts=excluded.attempts,
    window_started_at=excluded.window_started_at, blocked_until=excluded.blocked_until`)
    .bind(key, attempts, inWindow ? row.window_started_at : new Date(now).toISOString(), blocked).run();
  return !blocked;
}

export async function allowRateLimitedAction(env, request, bindingName, scope, fallbackIdentifier) {
  const limiter = env[bindingName];
  if (limiter?.limit) {
    const ip = rateLimitClientKey(env, request);
    const result = await limiter.limit({ key: scope + ':' + ip });
    return Boolean(result?.success);
  }
  return recordFailedAttempt(env, request, fallbackIdentifier);
}

async function awardAchievements(env, playerId) {
  const [planetCount, teaCount, starCount, perfectCount] = await Promise.all([
    env.DB.prepare('SELECT COUNT(*) AS n FROM planet_progress WHERE player_id = ? AND best_stars > 0').bind(playerId).first(),
    env.DB.prepare('SELECT COUNT(*) AS n FROM player_teas WHERE player_id = ?').bind(playerId).first(),
    env.DB.prepare('SELECT COALESCE(SUM(best_stars),0) AS n FROM planet_progress WHERE player_id = ?').bind(playerId).first(),
    env.DB.prepare('SELECT COUNT(*) AS n FROM planet_progress WHERE player_id = ? AND best_stars = 3').bind(playerId).first(),
  ]);
  const n = Number(planetCount?.n || 0), teas = Number(teaCount?.n || 0);
  const stars = Number(starCount?.n || 0), perfect = Number(perfectCount?.n || 0);
  const unlocked = [];
  const add = (id, condition) => { if (condition) unlocked.push(id); };
  add('first_harvest', n >= 1);
  add('five_planets', n >= 5);
  add('first_galaxy', n >= 6);
  add('second_galaxy', n >= 12);
  add('third_galaxy', n >= 18);
  add('fourth_galaxy', n >= 24);
  add('all_planets', n >= 30);
  add('five_teas', teas >= 5);
  add('fifteen_teas', teas >= 15);
  add('all_teas', teas >= 30);
  add('ten_stars', stars >= 10);
  add('thirty_stars', stars >= 30);
  add('perfect_harvest', perfect >= 1);
  add('perfect_ten', perfect >= 10);
  const newly = [];
  for (const id of unlocked) {
    const inserted = await env.DB.prepare('INSERT OR IGNORE INTO player_achievements (player_id, achievement_id) VALUES (?, ?)')
      .bind(playerId, id).run();
    if (inserted.meta?.changes) newly.push(id);
  }
  return newly;
}

async function completeStage(env, playerId, stage, earnedStars) {
  const previous = await env.DB.prepare('SELECT best_stars FROM planet_progress WHERE player_id = ? AND stage_id = ?')
    .bind(playerId, stage).first();
  const oldStars = Number(previous?.best_stars || 0);
  const best = Math.max(oldStars, earnedStars);
  const first = oldStars === 0;
  const reward = first ? 50 + best * 10 : Math.max(0, best - oldStars) * 10;
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO planet_progress (player_id, stage_id, best_stars, attempts, first_blessed_at)
      VALUES (?, ?, ?, 1, CASE WHEN ? THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') ELSE NULL END)
      ON CONFLICT(player_id, stage_id) DO UPDATE SET best_stars=MAX(planet_progress.best_stars, excluded.best_stars),
      attempts=planet_progress.attempts+1, first_blessed_at=COALESCE(planet_progress.first_blessed_at, excluded.first_blessed_at),
      updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')`).bind(playerId, stage, best, first ? 1 : 0),
    ...(first ? [env.DB.prepare('INSERT OR IGNORE INTO player_teas (player_id, tea_id) VALUES (?, ?)').bind(playerId, stage)] : []),
    env.DB.prepare('INSERT OR IGNORE INTO player_progress (player_id) VALUES (?)').bind(playerId),
    env.DB.prepare('UPDATE player_progress SET unlocked_stage=MAX(unlocked_stage, ?), rhythm_points=rhythm_points+?, updated_at=strftime(\'%Y-%m-%dT%H:%M:%fZ\',\'now\') WHERE player_id=?')
      .bind(Math.min(30, stage + 1), reward, playerId),
    env.DB.prepare('INSERT INTO stage_progress_events (id,player_id,stage_id,stars) VALUES (?,?,?,?)')
      .bind(crypto.randomUUID(), playerId, stage, earnedStars),
  ]);
  const achievements = await awardAchievements(env, playerId);
  return { stage, stars: best, teaEarned: first, rhythmPointsEarned: reward, achievements };
}

async function progressSnapshot(env, playerId) {
  const [summary, planets, teas, achievements] = await Promise.all([
    env.DB.prepare('SELECT unlocked_stage, rhythm_points, settings_json FROM player_progress WHERE player_id = ?').bind(playerId).first(),
    env.DB.prepare('SELECT stage_id, best_stars, attempts FROM planet_progress WHERE player_id = ? ORDER BY stage_id').bind(playerId).all(),
    env.DB.prepare('SELECT tea_id FROM player_teas WHERE player_id = ? ORDER BY tea_id').bind(playerId).all(),
    env.DB.prepare('SELECT achievement_id, earned_at FROM player_achievements WHERE player_id = ? ORDER BY earned_at').bind(playerId).all(),
  ]);
  let settings = {}; try { settings = JSON.parse(summary?.settings_json || '{}'); } catch { settings = {}; }
  return {
    unlockedStage: Number(summary?.unlocked_stage || 1),
    rhythmPoints: Number(summary?.rhythm_points || 0),
    settings,
    planets: result(planets).map((p) => ({ stage: Number(p.stage_id), stars: Number(p.best_stars), attempts: Number(p.attempts) })),
    teas: result(teas).map((p) => Number(p.tea_id)),
    achievements: result(achievements).map((p) => ({ id: p.achievement_id, earnedAt: p.earned_at })),
  };
}

function normalizeGuestProgress(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const rawPlanets = Array.isArray(value.planets) ? value.planets : [];
  if (rawPlanets.length > 30) return null;
  const seen = new Set(), planets = [];
  for (const item of rawPlanets) {
    if (!item || typeof item !== 'object') return null;
    const stage = Number(item.stage), stars = Number(item.stars);
    if (!Number.isInteger(stage) || stage < 1 || stage > 30 || !Number.isInteger(stars) || stars < 1 || stars > 3 || seen.has(stage)) return null;
    seen.add(stage); planets.push({ stage, stars });
  }
  const rhythmPoints = Number(value.rhythmPoints ?? 0);
  if (!Number.isSafeInteger(rhythmPoints) || rhythmPoints < 0 || rhythmPoints > 1000000) return null;
  const rawOwned = value.ownedItems ?? [];
  if (!Array.isArray(rawOwned) || rawOwned.length > SHOP_ITEMS.length) return null;
  const ownedItems = [...new Set(rawOwned)];
  if (ownedItems.length !== rawOwned.length || ownedItems.some((id) => !SHOP_ITEMS.some((item) => item.id === id))) return null;
  const selectedColor = value.selectedColor === 'default' || SHOP_ITEMS.some((item) => item.id === value.selectedColor && item.type === 'color' && ownedItems.includes(item.id))
    ? (value.selectedColor || 'default') : 'default';
  const selectedAccessory = value.selectedAccessory === 'none' || SHOP_ITEMS.some((item) => item.id === value.selectedAccessory && item.type === 'accessory' && ownedItems.includes(item.id))
    ? (value.selectedAccessory || 'none') : 'none';
  const unlockedStage = Math.min(30, Math.max(1, ...planets.map((planet) => planet.stage + 1)));
  const settings = { ownedItems, selectedColor, selectedAccessory, selectedItem: selectedAccessory !== 'none' ? selectedAccessory : selectedColor };
  return { planets: planets.sort((a, b) => a.stage - b.stage), rhythmPoints, unlockedStage, settings };
}

export async function handleAccountApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (!path.startsWith('/api/auth/') && !path.startsWith('/api/progress') && !path.startsWith('/api/shop') && !path.startsWith('/api/profile') && path !== '/api/owner/email-vault-migration') return null;
  if (request.method !== 'GET' && !sameOrigin(request)) return json({ error: 'origin_not_allowed' }, 403);

  if (path === '/api/owner/email-vault-migration') {
    if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, { Allow: 'POST' });
    if (request.headers.get('Origin') !== url.origin || request.headers.get('Sec-Fetch-Site') === 'cross-site') {
      return json({ error: 'origin_not_allowed' }, 403);
    }
    const owner = await currentPlayer(request, env);
    if (!owner) return json({ error: 'not_signed_in' }, 401);
    const permission = await env.DB.prepare('SELECT 1 AS allowed FROM owner_roles WHERE player_id=?').bind(owner.id).first();
    if (!permission) return json({ error: 'owner_access_required' }, 403);
    if (!env.EMAIL_VAULT_KEY) return json({ error: 'email_security_unavailable' }, 503);
    let data;
    try { data = await body(request); } catch { return json({ error: 'invalid_request' }, 400); }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return json({ error: 'invalid_request' }, 400);
    if (data.confirm !== 'TA-TE-EMAIL-VAULT-MIGRATION') return json({ error: 'migration_confirmation_required' }, 400);
    try {
      if (data.action === 'prepare') return json(await prepareLegacyEmailBatch(env, data.limit));
      if (data.action === 'verify') return json(await verifyLegacyEmailVault(env));
      if (data.action === 'finalize') {
        if (data.finalizeConfirm !== 'CLEAR-PLAINTEXT-EMAILS') return json({ error: 'finalize_confirmation_required' }, 400);
        return json(await finalizeLegacyEmailVault(env));
      }
      return json({ error: 'migration_action_invalid' }, 400);
    } catch (error) {
      const message = String(error?.message || 'email_migration_failed');
      const status = message.includes('not_configured') ? 503 : 409;
      return json({ error: message.split(':')[0] }, status);
    }
  }



  if(path==='/api/auth/verify-email'&&request.method==='POST') {
    if(!env.EMAIL_VAULT_KEY)return json({error:'email_security_unavailable'},503);
    let data;try{data=await body(request);}catch{return json({error:'invalid_request'},400);}
    const token=String(data.token||'');
    if(!/^[a-f0-9]{64}$/.test(token))return json({error:'verification_invalid'},400);
    const tokenHash=await digest(token);
    const challenge=await env.DB.prepare("SELECT player_id,email,email_ciphertext,email_lookup_hash FROM email_challenges WHERE token_hash=? AND purpose='verify' AND expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(tokenHash).first();
    if(!challenge)return json({error:'verification_invalid'},400);
    const challengeEmail = challenge.email_ciphertext
      ? await decryptEmail(env, challenge.email_ciphertext, 'email_challenges:' + tokenHash)
      : challenge.email;
    const challengeLookup = challenge.email_lookup_hash || await emailLookupHash(env, challengeEmail);
    let updated;
    try {
      updated=await env.DB.prepare("UPDATE players SET email_verified=1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND ((email_lookup_hash=? AND email_lookup_hash IS NOT NULL) OR (email_lookup_hash IS NULL AND email=?)) AND NOT EXISTS (SELECT 1 FROM players AS existing WHERE existing.id<>players.id AND existing.email_verified=1 AND ((existing.email_lookup_hash=? AND existing.email_lookup_hash IS NOT NULL) OR (existing.email IS NOT NULL AND existing.email=?)))")
        .bind(challenge.player_id,challengeLookup,challengeEmail,challengeLookup,challengeEmail).run();
    } catch(error) {
      if(String(error?.message||'').includes('UNIQUE constraint failed')) return json({error:'verification_invalid'},409);
      throw error;
    }
    if(!updated.meta?.changes)return json({error:'verification_invalid'},400);
    await env.DB.prepare("DELETE FROM email_challenges WHERE player_id=? AND purpose='verify'").bind(challenge.player_id).run();
    return json({ok:true});
  }

  if(path==='/api/auth/email/verification'&&request.method==='POST') {
    const player=await currentPlayer(request,env);
    if(!player)return json({error:'not_signed_in'},401);
    if(!player.email)return json({error:'email_missing'},400);
    if(player.email_verified)return json({ok:true,alreadyVerified:true});
    try{
      const result=await createEmailChallenge(env,player,'verify',url.origin);
      if(result.sent)return json({ok:true,sent:true});
      if(result.reason==='not_configured')return json({error:'email_service_unavailable'},503);
      if(result.reason==='email_security_unavailable')return json({error:'email_security_unavailable'},503);
      if(result.reason==='rate_limited')return json({error:'email_rate_limited'},429);
      return json({error:'email_delivery_failed'},503);
    }catch(error){
      console.warn('Email verification delivery failed',{errorName:error instanceof Error?error.name:'UnknownError'});
      return json({error:'email_delivery_failed'},503);
    }
  }

  if(path==='/api/auth/email/update'&&request.method==='POST') {
    const player=await currentPlayer(request,env);
    if(!player)return json({error:'not_signed_in'},401);
    let data;try{data=await body(request);}catch{return json({error:'invalid_request'},400);}
    const email=cleanName(data.email);
    const password=String(data.password||'');
    if(!email||!validEmail(email))return json({error:'email_invalid'},400);
    if(email===player.email)return json({error:'email_unchanged'},400);
    if(password.length<10||password.length>128)return json({error:'reauthentication_required'},401);
    const reauthIdentifier='email-update:'+player.username;
    if(await isRateLimited(env,request,reauthIdentifier))return json({error:'rate_limited'},429);
    const credentials=await env.DB.prepare('SELECT password_hash,password_salt FROM players WHERE id=?').bind(player.id).first();
    const candidate=credentials?await passwordHash(password,credentials.password_salt):'';
    if(!credentials||!safeEqual(candidate,credentials.password_hash)){
      if(!await recordFailedAttempt(env,request,reauthIdentifier))return json({error:'rate_limited'},429);
      return json({error:'credentials_invalid'},401);
    }
    await clearLoginAttempts(env,request,reauthIdentifier);
    if(!env.EMAIL_VAULT_KEY)return json({error:'email_security_unavailable'},503);
    const emailHash=await emailLookupHash(env,email);
    const existing=await env.DB.prepare('SELECT id FROM players WHERE email_verified=1 AND ((email_lookup_hash=? AND email_lookup_hash IS NOT NULL) OR (email IS NOT NULL AND email=?)) AND id<>?').bind(emailHash,email,player.id).first();
    if(existing)return json({error:'account_exists'},409);
    const emailCiphertext=await encryptEmail(env,email,'players:'+player.id);
    const updated=await env.DB.prepare("UPDATE players SET email=NULL,email_ciphertext=?,email_lookup_hash=?,email_key_version=1,email_verified=0,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?")
      .bind(emailCiphertext,emailHash,player.id).run();
    if(!updated.meta?.changes)return json({error:'email_update_failed'},409);
    const challengeResult=await createEmailChallenge(env,{id:player.id,username:player.username,email},'verify',url.origin);
    if(!challengeResult.sent){
      return json({ok:true,verificationSent:false,reason:challengeResult.reason||'delivery_failed'});
    }
    return json({ok:true,verificationSent:true,user:{id:player.id,username:player.username,email,emailVerified:false}});
  }

  if(path==='/api/auth/password-reset/request'&&request.method==='POST') {
    if(!isEmailConfigured(env)) return json({error:'email_service_unavailable'},503);
    if(!env.EMAIL_VAULT_KEY)return json({error:'email_security_unavailable'},503);
    if (!await allowRateLimitedAction(env, request, 'PASSWORD_RESET_LIMITER', 'password-reset', 'password-reset')) {
      return json({ error: 'request_rate_limited' }, 429, { 'Retry-After': '60' });
    }
    let data;try{data=await body(request);}catch{return json({error:'invalid_request'},400);}
    const email=cleanName(data.email);
    if(!validEmail(email)||!email)return json({error:'email_invalid'},400);
    const emailHash=await emailLookupHash(env,email);
    const row=await env.DB.prepare('SELECT id,username,email,email_ciphertext,email_lookup_hash FROM players WHERE email_verified=1 AND ((email_lookup_hash=? AND email_lookup_hash IS NOT NULL) OR (email IS NOT NULL AND email=?))').bind(emailHash,email).first();
    const player=row ? { ...row, email: await playerEmail(env,row) } : null;
    if(player){
      try{await createEmailChallenge(env,player,'recovery',url.origin);}
      catch(error){console.warn('Password recovery delivery failed',{errorName:error instanceof Error?error.name:'UnknownError'});}
    }
    return json({ok:true});
  }

  if(path==='/api/auth/password-reset/complete'&&request.method==='POST') {
    let data;try{data=await body(request);}catch{return json({error:'invalid_request'},400);}
    const token=String(data.token||''),password=String(data.password||'');
    if(!/^[a-f0-9]{64}$/.test(token))return json({error:'recovery_invalid'},400);
    if(password.length<10||password.length>128)return json({error:'password_invalid'},400);
    const challenge=await env.DB.prepare("SELECT player_id FROM email_challenges WHERE token_hash=? AND purpose='recovery' AND expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(await digest(token)).first();
    if(!challenge)return json({error:'recovery_invalid'},400);
    const salt=randomToken(16),hash=await passwordHash(password,salt);
    await env.DB.batch([
      env.DB.prepare("UPDATE players SET password_hash=?,password_salt=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(hash,salt,challenge.player_id),
      env.DB.prepare('DELETE FROM sessions WHERE player_id=?').bind(challenge.player_id),
      env.DB.prepare('DELETE FROM email_challenges WHERE player_id=?').bind(challenge.player_id),
    ]);
    return json({ok:true});
  }

  if (path === '/api/auth/register' && request.method === 'POST') {
    let data;
    try { data = await body(request); } catch { return json({ error: 'invalid_request' }, 400); }
    const username = cleanName(data.username);
    const email = cleanName(data.email);
    const password = String(data.password || '');
    if (!validName(username)) return json({ error: 'username_invalid' }, 400);
    if (password.length < 10 || password.length > 128) return json({ error: 'password_invalid' }, 400);
    if (!validEmail(email)) return json({ error: 'email_invalid' }, 400);
    if (data.termsAccepted !== true || data.privacyAcknowledged !== true || data.agePermissionConfirmed !== true) {
      return json({ error: 'legal_acceptance_required' }, 400);
    }
    const guestProgress = data.guestProgress == null ? null : normalizeGuestProgress(data.guestProgress);
    if (data.guestProgress != null && !guestProgress) return json({ error: 'guest_progress_invalid' }, 400);
    const registrationKey = 'registration';
    let stage = 'rate_limit_check';
    try {
      if (!await allowRateLimitedAction(env, request, 'REGISTRATION_LIMITER', 'registration', registrationKey)) {
        return json({ error: 'rate_limited' }, 429, { 'Retry-After': '60' });
      }
      stage = 'id_generation';
      const id = crypto.randomUUID();
      const salt = randomToken(16);
      const hash = await passwordHash(password, salt, (nextStage) => { stage = nextStage; });
      stage = 'database_insert';
      try {
        if (email && !env.EMAIL_VAULT_KEY) return json({ error: 'email_security_unavailable' }, 503);
        const emailHash = email ? await emailLookupHash(env,email) : null;
        if (email) {
          const existingEmail = await env.DB.prepare('SELECT id FROM players WHERE email_verified=1 AND ((email_lookup_hash=? AND email_lookup_hash IS NOT NULL) OR (email IS NOT NULL AND email=?))').bind(emailHash,email).first();
          if (existingEmail) return json({ error: 'account_exists' }, 409);
        }
        const emailCiphertext = email ? await encryptEmail(env,email,'players:'+id) : null;
        const initial = guestProgress || { unlockedStage: 1, rhythmPoints: 0, settings: {}, planets: [] };
        const statements = [
          env.DB.prepare('INSERT INTO players (id, username, email, email_ciphertext, email_lookup_hash, email_key_version, password_hash, password_salt) VALUES (?, ?, NULL, ?, ?, ?, ?, ?)')
            .bind(id, username, emailCiphertext, emailHash, email ? 1 : null, hash, salt),
          env.DB.prepare('INSERT INTO player_progress (player_id, unlocked_stage, rhythm_points, settings_json) VALUES (?, ?, ?, ?)')
            .bind(id, initial.unlockedStage, initial.rhythmPoints, JSON.stringify(initial.settings)),
        ];
        for (const planet of initial.planets) {
          statements.push(env.DB.prepare(`INSERT INTO planet_progress (player_id, stage_id, best_stars, attempts, first_blessed_at)
            VALUES (?, ?, ?, 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'))`).bind(id, planet.stage, planet.stars));
          statements.push(env.DB.prepare('INSERT INTO player_teas (player_id, tea_id) VALUES (?, ?)').bind(id, planet.stage));
        }
        await env.DB.batch(statements);
      } catch (error) {
        if (String(error?.message || '').includes('UNIQUE constraint failed')) {
          return json({ error: 'account_exists' }, 409);
        }
        throw error;
      }
      if (guestProgress?.planets.length) {
        try { await awardAchievements(env, id); }
        catch (error) {
          // The account and imported progress are already committed. Achievement
          // bookkeeping is best-effort and must not make registration appear to fail.
          console.warn('Guest-import achievement bookkeeping failed', { errorName: error instanceof Error ? error.name : 'UnknownError' });
        }
      }
      stage = 'session_creation';
      const cookie = await startSession(request, env, id);
      stage = 'progress_snapshot';
      const progress = await progressSnapshot(env, id);
      let emailVerificationSent=false;
      let emailServiceConfigured=isEmailConfigured(env);
      if(email&&emailServiceConfigured){
        try{emailVerificationSent=(await createEmailChallenge(env,{id,username,email},'verify',url.origin)).sent;}
        catch(error){console.warn('Registration verification email failed',{errorName:error instanceof Error?error.name:'UnknownError'});}
      }
      return json({ user: { id, username, email: email || null, emailVerified: false }, emailVerificationSent, emailServiceConfigured, progress }, 201, { 'Set-Cookie': cookie });
    } catch (error) {
      // Log only the failing stage and exception class; never log credentials or identifiers.
      console.error('Account registration failed', { stage, errorName: error instanceof Error ? error.name : 'UnknownError' });
      return json({ error: 'registration_unavailable' }, 503);
    }
  }

  if (path === '/api/auth/login' && request.method === 'POST') {
    let data;
    try { data = await body(request); } catch { return json({ error: 'invalid_request' }, 400); }
    const identifier = cleanName(data.identifier);
    const password = String(data.password || '');
    if (!identifier || password.length > 128) return json({ error: 'credentials_invalid' }, 400);
    if (identifier.includes('@') && validEmail(identifier) && !env.EMAIL_VAULT_KEY) return json({ error: 'email_security_unavailable' }, 503);
    if (await isRateLimited(env, request, identifier)) return json({ error: 'rate_limited' }, 429);
    const identifierEmailHash = identifier.includes('@') && validEmail(identifier) ? await emailLookupHash(env,identifier) : null;
    const player = await env.DB.prepare('SELECT id, username, email, email_ciphertext, email_lookup_hash, email_verified, password_hash, password_salt FROM players WHERE username = ? OR (email_verified = 1 AND ((email_lookup_hash=? AND email_lookup_hash IS NOT NULL) OR (email IS NOT NULL AND email=?)))')
      .bind(identifier, identifierEmailHash, identifier).first();
    const salt = player?.password_salt || 'ta-te-dummy-salt';
    const hash = await passwordHash(password, salt);
    if (!player || !safeEqual(hash, player.password_hash)) {
      if (!await recordFailedAttempt(env, request, identifier)) return json({ error: 'rate_limited' }, 429);
      return json({ error: 'credentials_invalid' }, 401);
    }
    await clearLoginAttempts(env, request, identifier);
    const cookie = await startSession(request, env, player.id);
    return json({ user: { id: player.id, username: player.username, email: await playerEmail(env,player), emailVerified: Boolean(player.email_verified) }, progress: await progressSnapshot(env, player.id) }, 200, { 'Set-Cookie': cookie });
  }

  if (path === '/api/auth/me' && request.method === 'GET') {
    const player = await currentPlayer(request, env);
    if (!player) return json({ user: null });
    return json({ user: { id: player.id, username: player.username, email: await playerEmail(env,player), emailVerified: Boolean(player.email_verified) }, progress: await progressSnapshot(env, player.id) });
  }

  if (path === '/api/profile/username' && request.method === 'POST') {
    const player = await currentPlayer(request, env);
    if (!player) return json({ error: 'not_signed_in' }, 401);
    let data; try { data = await body(request); } catch { return json({ error: 'invalid_request' }, 400); }
    const username = cleanName(data.username);
    const password = String(data.password || '');
    if (!validName(username)) return json({ error: 'username_invalid' }, 400);
    if (password.length < 10 || password.length > 128) return json({ error: 'password_invalid' }, 400);
    const credentials = await env.DB.prepare('SELECT password_hash, password_salt FROM players WHERE id = ?').bind(player.id).first();
    const candidate = await passwordHash(password, credentials.password_salt);
    if (!safeEqual(candidate, credentials.password_hash)) return json({ error: 'credentials_invalid' }, 401);
    try {
      const updated = await env.DB.prepare("UPDATE players SET username = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?")
        .bind(username, player.id).run();
      if (!updated.meta?.changes) return json({ error: 'profile_update_failed' }, 409);
    } catch (error) {
      if (String(error?.message || '').includes('UNIQUE constraint failed')) return json({ error: 'username_taken' }, 409);
      throw error;
    }
    return json({ username });
  }


  if (path === '/api/auth/logout' && request.method === 'POST') {
    const token = cookieToken(request);
    if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await digest(token)).run();
    return json({ ok: true }, 200, { 'Set-Cookie': clearCookie });
  }

  if (path === '/api/shop' && request.method === 'GET') {
    const player = await currentPlayer(request, env);
    if (!player) return json({ error: 'not_signed_in' }, 401);
    const progress = await progressSnapshot(env, player.id);
    return json({ items: SHOP_ITEMS, ownedItems: progress.settings.ownedItems || [], selectedItem: progress.settings.selectedItem || 'default', selectedColor: progress.settings.selectedColor || progress.settings.selectedItem || 'default', selectedAccessory: progress.settings.selectedAccessory || 'none', rhythmPoints: progress.rhythmPoints });
  }

  if (path === '/api/shop/buy' && request.method === 'POST') {
    const player = await currentPlayer(request, env);
    if (!player) return json({ error: 'not_signed_in' }, 401);
    let data; try { data = await body(request); } catch { return json({ error: 'invalid_request' }, 400); }
    const item = SHOP_ITEMS.find((entry) => entry.id === data.item);
    if (!item) return json({ error: 'item_invalid' }, 400);
    const row = await env.DB.prepare('SELECT rhythm_points, settings_json FROM player_progress WHERE player_id = ?').bind(player.id).first();
    const oldSettings = row?.settings_json || '{}';
    let settings = {}; try { settings = JSON.parse(oldSettings); } catch { settings = {}; }
    const owned = Array.isArray(settings.ownedItems) ? settings.ownedItems : [];
    if (owned.includes(item.id)) return json({ error: 'item_owned' }, 409);
    if (Number(row?.rhythm_points || 0) < item.cost) return json({ error: 'not_enough_points' }, 400);
    settings.ownedItems = [...owned, item.id];
    const update = await env.DB.prepare('UPDATE player_progress SET rhythm_points = rhythm_points - ?, settings_json = ?, updated_at = strftime(\'%Y-%m-%dT%H:%M:%fZ\',\'now\') WHERE player_id = ? AND rhythm_points >= ? AND settings_json = ?')
      .bind(item.cost, JSON.stringify(settings), player.id, item.cost, oldSettings).run();
    if (!update.meta?.changes) return json({ error: 'purchase_conflict' }, 409);
    const progress = await progressSnapshot(env, player.id);
    return json({ items: SHOP_ITEMS, ownedItems: progress.settings.ownedItems || [], selectedItem: progress.settings.selectedItem || 'default', selectedColor: progress.settings.selectedColor || progress.settings.selectedItem || 'default', selectedAccessory: progress.settings.selectedAccessory || 'none', rhythmPoints: progress.rhythmPoints });
  }

  if (path === '/api/shop/equip' && request.method === 'POST') {
    const player = await currentPlayer(request, env);
    if (!player) return json({ error: 'not_signed_in' }, 401);
    let data; try { data = await body(request); } catch { return json({ error: 'invalid_request' }, 400); }
    const selected = data.item === 'default' ? 'default' : SHOP_ITEMS.find((entry) => entry.id === data.item)?.id;
    if (!selected) return json({ error: 'item_invalid' }, 400);
    const row = await env.DB.prepare('SELECT settings_json FROM player_progress WHERE player_id = ?').bind(player.id).first();
    const oldSettings = row?.settings_json || '{}';
    let settings = {}; try { settings = JSON.parse(oldSettings); } catch { settings = {}; }
    if (!settings.selectedColor) settings.selectedColor = SHOP_ITEMS.find((entry) => entry.id === settings.selectedItem && entry.type === 'color')?.id || 'default';
    const owned = Array.isArray(settings.ownedItems) ? settings.ownedItems : [];
    if (selected !== 'default' && !owned.includes(selected)) return json({ error: 'item_not_owned' }, 403);
    const itemType = SHOP_ITEMS.find((entry) => entry.id === selected)?.type;
    if (selected === 'default') settings.selectedColor = 'default';
    else if (itemType === 'color') settings.selectedColor = selected;
    else if (itemType === 'accessory') settings.selectedAccessory = selected;
    settings.selectedItem = selected;
    const update = await env.DB.prepare('UPDATE player_progress SET settings_json = ?, updated_at = strftime(\'%Y-%m-%dT%H:%M:%fZ\',\'now\') WHERE player_id = ? AND settings_json = ?')
      .bind(JSON.stringify(settings), player.id, oldSettings).run();
    if (!update.meta?.changes) return json({ error: 'purchase_conflict' }, 409);
    const progress = await progressSnapshot(env, player.id);
    return json({ items: SHOP_ITEMS, ownedItems: progress.settings.ownedItems || [], selectedItem: progress.settings.selectedItem || 'default', selectedColor: progress.settings.selectedColor || progress.settings.selectedItem || 'default', selectedAccessory: progress.settings.selectedAccessory || 'none', rhythmPoints: progress.rhythmPoints });
  }

  if (path === '/api/progress' && request.method === 'GET') {
    const player = await currentPlayer(request, env);
    if (!player) return json({ error: 'not_signed_in' }, 401);
    return json(await progressSnapshot(env, player.id));
  }

  if (path === '/api/profile/settings' && request.method === 'POST') {
    const player = await currentPlayer(request, env);
    if (!player) return json({ error: 'not_signed_in' }, 401);
    let data; try { data = await body(request); } catch { return json({ error: 'invalid_request' }, 400); }
    const incoming = data.settings;
    if(incoming&&Object.prototype.hasOwnProperty.call(incoming,'openAll')){
      const permission=await env.DB.prepare("SELECT 1 AS allowed WHERE EXISTS(SELECT 1 FROM teacher_roles WHERE player_id=?) OR EXISTS(SELECT 1 FROM owner_roles WHERE player_id=?)").bind(player.id,player.id).first();
      if(!permission) return json({error:'teacher_access_required'},403);
    }
    const allowed = new Set(['name', 'level', 'meter', 'bars', 'bpm', 'lag', 'tutorial', 'openAll']);
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming) ||
        Object.keys(incoming).length === 0 || Object.keys(incoming).some((key) => !allowed.has(key))) {
      return json({ error: 'profile_settings_invalid' }, 400);
    }
    const clean = {};
    for (const [key, value] of Object.entries(incoming)) {
      if (key === 'name') {
        if (typeof value !== 'string' || value.length > 30) return json({ error: 'profile_settings_invalid' }, 400);
        clean.name = value.trim();
      } else if (key === 'level') {
        if (!Number.isInteger(Number(value)) || Number(value) < 1 || Number(value) > 8) return json({ error: 'profile_settings_invalid' }, 400);
        clean.level = Number(value);
      } else if (key === 'meter') {
        if (!['2/4','3/4','4/4','5/4','5/8','6/8','7/8','9/8','11/8','12/8','13/8','15/8','17/16'].includes(value)) return json({ error: 'profile_settings_invalid' }, 400);
        clean.meter = value;
      } else if (key === 'bars') {
        if (![1, 2, 4].includes(Number(value))) return json({ error: 'profile_settings_invalid' }, 400);
        clean.bars = Number(value);
      } else if (key === 'bpm') {
        if (![55, 70, 90].includes(Number(value))) return json({ error: 'profile_settings_invalid' }, 400);
        clean.bpm = Number(value);
      } else if (key === 'lag') {
        if (!Number.isFinite(Number(value)) || Number(value) < -1 || Number(value) > 1) return json({ error: 'profile_settings_invalid' }, 400);
        clean.lag = Number(value);
      } else if (key === 'tutorial') {
        if (value !== 'done') return json({ error: 'profile_settings_invalid' }, 400);
        clean.tutorial = value;
      } else if (key === 'openAll') {
        if (!['0', '1'].includes(String(value))) return json({ error: 'profile_settings_invalid' }, 400);
        clean.openAll = String(value);
      }
    }
    for (let attempt = 0; attempt < 4; attempt++) {
      const row = await env.DB.prepare('SELECT settings_json FROM player_progress WHERE player_id = ?').bind(player.id).first();
      const oldSettings = row?.settings_json || '{}';
      let settings = {}; try { settings = JSON.parse(oldSettings); } catch { settings = {}; }
      Object.assign(settings, clean);
      const update = await env.DB.prepare("UPDATE player_progress SET settings_json = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE player_id = ? AND settings_json = ?")
        .bind(JSON.stringify(settings), player.id, oldSettings).run();
      if (update.meta?.changes) return json({ settings: clean });
    }
    return json({ error: 'profile_settings_conflict' }, 409);
  }

  if (path === '/api/progress/practice' && request.method === 'POST') {
    const player = await currentPlayer(request, env);
    if (!player) return json({ error: 'not_signed_in' }, 401);
    let data; try { data = await body(request); } catch { return json({ error: 'invalid_request' }, 400); }
    const requested = Number(data.points);
    if (!Number.isInteger(requested) || requested < 1 || requested > 8) return json({ error: 'practice_reward_invalid' }, 400);
    const day = new Date().toISOString().slice(0, 10);
    for (let attempt = 0; attempt < 3; attempt++) {
      const row = await env.DB.prepare('SELECT rhythm_points, settings_json FROM player_progress WHERE player_id = ?').bind(player.id).first();
      let settings = {}; try { settings = JSON.parse(row?.settings_json || '{}'); } catch { settings = {}; }
      const used = settings.practiceRewardDate === day ? Number(settings.practiceRewardPoints || 0) : 0;
      const awarded = Math.max(0, Math.min(requested, 40 - used));
      if (!awarded) return json({ pointsAwarded: 0, rhythmPoints: Number(row?.rhythm_points || 0), dailyCapReached: true });
      settings.practiceRewardDate = day;
      settings.practiceRewardPoints = used + awarded;
      const update = await env.DB.prepare(`UPDATE player_progress SET rhythm_points = rhythm_points + ?, settings_json = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE player_id = ? AND settings_json = ?`)
        .bind(awarded, JSON.stringify(settings), player.id, row?.settings_json || '{}').run();
      if (update.meta?.changes) return json({ pointsAwarded: awarded, rhythmPoints: Number(row?.rhythm_points || 0) + awarded, dailyCapReached: used + awarded >= 40 });
    }
    return json({ error: 'practice_reward_conflict' }, 409);
  }

  if (path === '/api/progress/complete' && request.method === 'POST') {
    const player = await currentPlayer(request, env);
    if (!player) return json({ error: 'not_signed_in' }, 401);
    let data;
    try { data = await body(request); } catch { return json({ error: 'invalid_request' }, 400); }
    const stage = Number(data.stage), accuracy = Number(data.accuracy), turns = Number(data.turns);
    if (!Number.isInteger(stage) || stage < 1 || stage > 30 || !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 1 || !Number.isInteger(turns) || turns < 1 || turns > 100) {
      return json({ error: 'completion_invalid' }, 400);
    }
    const stars = accuracy >= 0.92 ? 3 : accuracy >= 0.78 ? 2 : 1;
    const progressRow=await env.DB.prepare('SELECT unlocked_stage,settings_json FROM player_progress WHERE player_id=?').bind(player.id).first();
    const unlockedStage=Number(progressRow?.unlocked_stage||1);
    let settings={};try{settings=JSON.parse(progressRow?.settings_json||'{}')}catch{}
    const teacher=await env.DB.prepare("SELECT 1 AS allowed WHERE EXISTS(SELECT 1 FROM teacher_roles WHERE player_id=?) OR EXISTS(SELECT 1 FROM owner_roles WHERE player_id=?)").bind(player.id,player.id).first();
    const maySkip=Boolean(teacher&&settings.openAll==='1');
    if(stage>unlockedStage+1&&!maySkip) return json({error:'stage_locked'},403);
    const reward = await completeStage(env, player.id, stage, stars);
    return json({ reward, progress: await progressSnapshot(env, player.id) });
  }

  return json({ error: 'not_found' }, 404);
}


export async function purgeExpiredAccountData(env) {
  const now = new Date().toISOString();
  const oldAttempts = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const results = await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now),
    env.DB.prepare('DELETE FROM email_challenges WHERE expires_at <= ?').bind(now),
    env.DB.prepare('DELETE FROM login_attempts WHERE window_started_at <= ? AND (blocked_until IS NULL OR blocked_until <= ?)').bind(oldAttempts, now),
  ]);
  return {
    sessions: results[0]?.meta?.changes || 0,
    emailChallenges: results[1]?.meta?.changes || 0,
    loginAttempts: results[2]?.meta?.changes || 0,
  };
}
