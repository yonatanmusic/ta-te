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
const json = (data, status = 200, headers = {}) => Response.json(data, { status, headers });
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
  const length = Number(request.headers.get('Content-Length') || 0);
  if (length > 12000) throw new Error('too_large');
  return request.json();
};
const cleanName = (value) => String(value || '').trim().toLowerCase();
const validName = (value) => /^[a-z0-9_-]{3,20}$/.test(value);
export const validEmail = (value) => !value || (value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value));
const result = (r) => r?.results || [];

async function currentPlayer(request, env) {
  const token = cookieToken(request);
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const row = await env.DB.prepare(`SELECT p.id, p.username, p.email, p.email_verified
    FROM sessions s JOIN players p ON p.id = s.player_id
    WHERE s.token_hash = ? AND s.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ','now')`).bind(await digest(token)).first();
  return row || null;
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

async function loginAttemptKey(request, identifier) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  return digest(`${ip}| ${identifier}`);
}

async function isRateLimited(env, request, identifier) {
  const key = await loginAttemptKey(request, identifier);
  const row = await env.DB.prepare('SELECT blocked_until FROM login_attempts WHERE attempt_key = ?').bind(key).first();
  return Boolean(row?.blocked_until && Date.parse(row.blocked_until) > Date.now());
}

async function recordFailedAttempt(env, request, identifier) {
  const key = await loginAttemptKey(request, identifier);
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

function displayNameFromSettings(value, username) {
  try {
    const settings = JSON.parse(value || '{}');
    const name = typeof settings.name === 'string' ? settings.name.trim().slice(0, 30) : '';
    return name || username;
  } catch { return username; }
}

async function teacherPlayer(env, playerId) {
  return env.DB.prepare('SELECT player_id FROM teacher_roles WHERE player_id = ?').bind(playerId).first();
}

export async function handleAccountApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (!path.startsWith('/api/auth/') && !path.startsWith('/api/progress') && !path.startsWith('/api/shop') && !path.startsWith('/api/profile') && !path.startsWith('/api/teacher/') && !path.startsWith('/api/student/')) return null;
  if (request.method !== 'GET' && !sameOrigin(request)) return json({ error: 'origin_not_allowed' }, 403);

  if (path === '/api/auth/register' && request.method === 'POST') {
    let data;
    try { data = await body(request); } catch { return json({ error: 'invalid_request' }, 400); }
    const username = cleanName(data.username);
    const email = cleanName(data.email);
    const password = String(data.password || '');
    if (!validName(username)) return json({ error: 'username_invalid' }, 400);
    if (password.length < 10 || password.length > 128) return json({ error: 'password_invalid' }, 400);
    if (!validEmail(email)) return json({ error: 'email_invalid' }, 400);
    const guestProgress = data.guestProgress == null ? null : normalizeGuestProgress(data.guestProgress);
    if (data.guestProgress != null && !guestProgress) return json({ error: 'guest_progress_invalid' }, 400);
    const registrationKey = 'register:' + username;
    let stage = 'rate_limit_check';
    try {
      if (await isRateLimited(env, request, registrationKey)) return json({ error: 'rate_limited' }, 429);
      stage = 'id_generation';
      const id = crypto.randomUUID();
      const salt = randomToken(16);
      const hash = await passwordHash(password, salt, (nextStage) => { stage = nextStage; });
      stage = 'database_insert';
      try {
        const initial = guestProgress || { unlockedStage: 1, rhythmPoints: 0, settings: {}, planets: [] };
        const statements = [
          env.DB.prepare('INSERT INTO players (id, username, email, password_hash, password_salt) VALUES (?, ?, ?, ?, ?)')
            .bind(id, username, email || null, hash, salt),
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
          if (!await recordFailedAttempt(env, request, registrationKey)) return json({ error: 'rate_limited' }, 429);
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
      stage = 'clear_rate_limit';
      await clearLoginAttempts(env, request, registrationKey);
      stage = 'session_creation';
      const cookie = await startSession(request, env, id);
      stage = 'progress_snapshot';
      const progress = await progressSnapshot(env, id);
      return json({ user: { id, username, email: email || null, emailVerified: false }, progress }, 201, { 'Set-Cookie': cookie });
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
    if (await isRateLimited(env, request, identifier)) return json({ error: 'rate_limited' }, 429);
    const player = await env.DB.prepare('SELECT id, username, email, email_verified, password_hash, password_salt FROM players WHERE username = ? OR (email = ? AND email_verified = 1)')
      .bind(identifier, identifier).first();
    const salt = player?.password_salt || 'ta-te-dummy-salt';
    const hash = await passwordHash(password, salt);
    if (!player || !safeEqual(hash, player.password_hash)) {
      if (!await recordFailedAttempt(env, request, identifier)) return json({ error: 'rate_limited' }, 429);
      return json({ error: 'credentials_invalid' }, 401);
    }
    await clearLoginAttempts(env, request, identifier);
    const cookie = await startSession(request, env, player.id);
    return json({ user: { id: player.id, username: player.username, email: player.email, emailVerified: Boolean(player.email_verified) }, progress: await progressSnapshot(env, player.id) }, 200, { 'Set-Cookie': cookie });
  }

  if (path === '/api/auth/me' && request.method === 'GET') {
    const player = await currentPlayer(request, env);
    if (!player) return json({ user: null });
    return json({ user: { id: player.id, username: player.username, email: player.email, emailVerified: Boolean(player.email_verified) }, progress: await progressSnapshot(env, player.id) });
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

  if (path === '/api/teacher/me' && request.method === 'GET') {
    const player = await currentPlayer(request, env);
    if (!player) return json({ error: 'not_signed_in' }, 401);
    const role = await teacherPlayer(env, player.id);
    return json({ isTeacher: Boolean(role) });
  }

  if (path.startsWith('/api/teacher/')) {
    const player = await currentPlayer(request, env);
    if (!player) return json({ error: 'not_signed_in' }, 401);
    if (!await teacherPlayer(env, player.id)) return json({ error: 'teacher_access_required' }, 403);

    if (path === '/api/teacher/link-requests' && request.method === 'POST') {
      let data; try { data = await body(request); } catch { return json({ error: 'invalid_request' }, 400); }
      const username = cleanName(data.username);
      if (!validName(username)) return json({ error: 'username_invalid' }, 400);
      const student = await env.DB.prepare('SELECT id, username FROM players WHERE username = ?').bind(username).first();
      if (!student) return json({ error: 'student_not_found' }, 404);
      if (student.id === player.id) return json({ error: 'cannot_link_self' }, 400);
      const existing = await env.DB.prepare('SELECT id FROM teacher_student_links WHERE teacher_id = ? AND student_id = ? AND revoked_at IS NULL')
        .bind(player.id, student.id).first();
      if (existing) return json({ error: 'already_linked' }, 409);
      const id = crypto.randomUUID();
      try {
        await env.DB.prepare('INSERT INTO teacher_link_requests (id, teacher_id, student_id) VALUES (?, ?, ?)')
          .bind(id, player.id, student.id).run();
      } catch (error) {
        if (String(error?.message || '').includes('UNIQUE constraint failed')) return json({ error: 'request_pending' }, 409);
        throw error;
      }
      return json({ request: { id, username: student.username, status: 'pending' } }, 201);
    }

    if (path === '/api/teacher/invites' && request.method === 'POST') {
      const id = crypto.randomUUID();
      const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      const bytes = new Uint8Array(8); crypto.getRandomValues(bytes);
      const code = Array.from(bytes, (value) => alphabet[value % alphabet.length]).join('');
      const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString();
      await env.DB.prepare('INSERT INTO teacher_invites (id, teacher_id, code_hash, expires_at) VALUES (?, ?, ?, ?)')
        .bind(id, player.id, await digest(code), expiresAt).run();
      return json({ code, expiresAt }, 201);
    }

    if (path === '/api/teacher/students' && request.method === 'GET') {
      const rows = result(await env.DB.prepare(`SELECT l.id AS link_id, p.id, p.username, pp.settings_json,
          pp.unlocked_stage, pp.rhythm_points, pp.updated_at,
          COUNT(DISTINCT CASE WHEN planet.best_stars > 0 THEN planet.stage_id END) AS completed_stages,
          COALESCE(SUM(planet.best_stars), 0) AS total_stars,
          MAX(planet.updated_at) AS last_stage_activity
        FROM teacher_student_links l
        JOIN players p ON p.id = l.student_id
        LEFT JOIN player_progress pp ON pp.player_id = p.id
        LEFT JOIN planet_progress planet ON planet.player_id = p.id
        WHERE l.teacher_id = ? AND l.revoked_at IS NULL
        GROUP BY l.id, p.id, p.username, pp.settings_json, pp.unlocked_stage, pp.rhythm_points, pp.updated_at
        ORDER BY p.username COLLATE NOCASE`).bind(player.id).all());
      return json({ students: rows.map((row) => ({
        linkId: row.link_id, id: row.id, username: row.username,
        displayName: displayNameFromSettings(row.settings_json, row.username),
        unlockedStage: Number(row.unlocked_stage || 1), rhythmPoints: Number(row.rhythm_points || 0),
        completedStages: Number(row.completed_stages || 0), totalStars: Number(row.total_stars || 0),
        lastActivity: row.last_stage_activity || row.updated_at || null,
      })) });
    }

    const studentMatch = path.match(/^\/api\/teacher\/students\/([a-f0-9-]{36})$/);
    if (studentMatch && request.method === 'GET') {
      const link = await env.DB.prepare('SELECT 1 FROM teacher_student_links WHERE teacher_id = ? AND student_id = ? AND revoked_at IS NULL')
        .bind(player.id, studentMatch[1]).first();
      if (!link) return json({ error: 'student_not_linked' }, 404);
      const student = await env.DB.prepare('SELECT id, username FROM players WHERE id = ?').bind(studentMatch[1]).first();
      const fullProgress = await progressSnapshot(env, student.id);
      const progress = {
        unlockedStage: fullProgress.unlockedStage,
        rhythmPoints: fullProgress.rhythmPoints,
        planets: fullProgress.planets,
        teas: fullProgress.teas,
        achievements: fullProgress.achievements,
      };
      return json({ student: { id: student.id, username: student.username, displayName: displayNameFromSettings(JSON.stringify(fullProgress.settings), student.username) }, progress });
    }

    const revokeMatch = path.match(/^\/api\/teacher\/links\/([a-f0-9-]{36})$/);
    if (revokeMatch && request.method === 'DELETE') {
      const result = await env.DB.prepare("UPDATE teacher_student_links SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? AND teacher_id = ? AND revoked_at IS NULL")
        .bind(revokeMatch[1], player.id).run();
      return result.meta?.changes ? json({ ok: true }) : json({ error: 'link_not_found' }, 404);
    }
  }

  if (path.startsWith('/api/student/')) {
    const player = await currentPlayer(request, env);
    if (!player) return json({ error: 'not_signed_in' }, 401);

    if (path === '/api/student/links' && request.method === 'GET') {
      const [links, requests] = await Promise.all([
        env.DB.prepare(`SELECT l.id, p.username, pp.settings_json FROM teacher_student_links l
          JOIN players p ON p.id = l.teacher_id LEFT JOIN player_progress pp ON pp.player_id = p.id
          WHERE l.student_id = ? AND l.revoked_at IS NULL ORDER BY p.username COLLATE NOCASE`).bind(player.id).all(),
        env.DB.prepare(`SELECT r.id, p.username, pp.settings_json, r.created_at FROM teacher_link_requests r
          JOIN players p ON p.id = r.teacher_id LEFT JOIN player_progress pp ON pp.player_id = p.id
          WHERE r.student_id = ? AND r.status = 'pending' ORDER BY r.created_at`).bind(player.id).all(),
      ]);
      return json({
        teachers: result(links).map((row) => ({ linkId: row.id, username: row.username, displayName: displayNameFromSettings(row.settings_json, row.username) })),
        requests: result(requests).map((row) => ({ id: row.id, username: row.username, displayName: displayNameFromSettings(row.settings_json, row.username), createdAt: row.created_at })),
      });
    }

    if (path === '/api/student/link-invites' && request.method === 'POST') {
      let data; try { data = await body(request); } catch { return json({ error: 'invalid_request' }, 400); }
      const code = String(data.code || '').trim().toUpperCase();
      const inviteAttemptId = 'teacher-invite:' + player.id;
      if (await isRateLimited(env, request, inviteAttemptId)) return json({ error: 'rate_limited' }, 429);
      if (!/^[A-HJ-NP-Z2-9]{8}$/.test(code)) {
        if (!await recordFailedAttempt(env, request, inviteAttemptId)) return json({ error: 'rate_limited' }, 429);
        return json({ error: 'invite_invalid' }, 400);
      }
      const invite = await env.DB.prepare(`SELECT i.id, i.teacher_id FROM teacher_invites i
        JOIN teacher_roles tr ON tr.player_id = i.teacher_id
        WHERE i.code_hash = ? AND i.redeemed_at IS NULL AND i.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ','now')`)
        .bind(await digest(code)).first();
      if (!invite) {\n        if (!await recordFailedAttempt(env, request, inviteAttemptId)) return json({ error: 'rate_limited' }, 429);\n        return json({ error: 'invite_invalid' }, 404);\n      }
      if (invite.teacher_id === player.id) return json({ error: 'cannot_link_self' }, 400);
      const existingLink = await env.DB.prepare('SELECT id FROM teacher_student_links WHERE teacher_id = ? AND student_id = ? AND revoked_at IS NULL')
        .bind(invite.teacher_id, player.id).first();
      if (existingLink) return json({ error: 'already_linked' }, 409);
      const existingRequest = await env.DB.prepare("SELECT id FROM teacher_link_requests WHERE teacher_id = ? AND student_id = ? AND status = 'pending'")
        .bind(invite.teacher_id, player.id).first();
      if (existingRequest) return json({ error: 'request_pending' }, 409);
      const requestId = crypto.randomUUID();
      const batch = await env.DB.batch([
        env.DB.prepare(`UPDATE teacher_invites SET redeemed_by = ?, redeemed_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
          WHERE id = ? AND redeemed_at IS NULL AND expires_at > strftime('%Y-%m-%dT%H:%M:%fZ','now')
          AND NOT EXISTS (SELECT 1 FROM teacher_link_requests WHERE teacher_id = ? AND student_id = ? AND status = 'pending')
          AND NOT EXISTS (SELECT 1 FROM teacher_student_links WHERE teacher_id = ? AND student_id = ? AND revoked_at IS NULL)`)
          .bind(player.id, invite.id, invite.teacher_id, player.id, invite.teacher_id, player.id),
        env.DB.prepare(`INSERT OR IGNORE INTO teacher_link_requests (id, teacher_id, student_id, invite_id)
          SELECT ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM teacher_invites WHERE id = ? AND redeemed_by = ? AND redeemed_at IS NOT NULL)
          AND NOT EXISTS (SELECT 1 FROM teacher_link_requests WHERE invite_id = ?)`)
          .bind(requestId, invite.teacher_id, player.id, invite.id, invite.id, player.id, invite.id),
      ]);
      if (!batch[0]?.meta?.changes || !batch[1]?.meta?.changes) return json({ error: 'invite_invalid' }, 409);
      return json({ request: { id: requestId, status: 'pending' } }, 201);
    }

    const decisionMatch = path.match(/^\/api\/student\/link-requests\/([a-f0-9-]{36})$/);
    if (decisionMatch && request.method === 'POST') {
      let data; try { data = await body(request); } catch { return json({ error: 'invalid_request' }, 400); }
      if (!['approve', 'decline'].includes(data.decision)) return json({ error: 'decision_invalid' }, 400);
      const linkRequest = await env.DB.prepare(`SELECT r.teacher_id FROM teacher_link_requests r
        JOIN teacher_roles tr ON tr.player_id = r.teacher_id
        WHERE r.id = ? AND r.student_id = ? AND r.status = 'pending'`)
        .bind(decisionMatch[1], player.id).first();
      if (!linkRequest) return json({ error: 'request_not_found' }, 404);
      if (data.decision === 'decline') {
        await env.DB.prepare("UPDATE teacher_link_requests SET status = 'declined', decided_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? AND student_id = ? AND status = 'pending'")
          .bind(decisionMatch[1], player.id).run();
        return json({ ok: true, status: 'declined' });
      }
      const linkId = crypto.randomUUID();
      const batch = await env.DB.batch([
        env.DB.prepare("UPDATE teacher_link_requests SET status = 'approved', decided_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? AND student_id = ? AND status = 'pending'")
          .bind(decisionMatch[1], player.id),
        env.DB.prepare(`INSERT OR IGNORE INTO teacher_student_links (id, teacher_id, student_id)
          SELECT ?, teacher_id, student_id FROM teacher_link_requests
          WHERE id = ? AND student_id = ? AND status = 'approved'
          AND NOT EXISTS (SELECT 1 FROM teacher_student_links WHERE teacher_id = ? AND student_id = ? AND revoked_at IS NULL)`)
          .bind(linkId, decisionMatch[1], player.id, linkRequest.teacher_id, player.id),
      ]);
      if (!batch[0]?.meta?.changes) return json({ error: 'request_not_found' }, 409);
      return json({ ok: true, status: 'approved' });
    }

    const unlinkMatch = path.match(/^\/api\/student\/links\/([a-f0-9-]{36})$/);
    if (unlinkMatch && request.method === 'DELETE') {
      const result = await env.DB.prepare("UPDATE teacher_student_links SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? AND student_id = ? AND revoked_at IS NULL")
        .bind(unlinkMatch[1], player.id).run();
      return result.meta?.changes ? json({ ok: true }) : json({ error: 'link_not_found' }, 404);
    }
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
    const reward = await completeStage(env, player.id, stage, stars);
    return json({ reward, progress: await progressSnapshot(env, player.id) });
  }

  return json({ error: 'not_found' }, 404);
}
