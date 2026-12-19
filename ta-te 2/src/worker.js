// The game server. Each game code is one "Room" (a Cloudflare Durable Object).
import { DurableObject } from 'cloudflare:workers';
import { generate, makeOptions, same, METERS } from '../public/js/rhythm.js';
import { averageTeamGain } from './room-scoring.js';
import { assignTeam, canAdmitPlayer, roomAlarmDelay } from './room-state.js';
import { handleAccountApi, purgeExpiredAccountData, allowRateLimitedAction } from './account.js';
import { handleEducationApi } from './education.js';
import { purgeExpiredRecordings } from './recordings.js';
import { handlePushApi } from './push.js';

const MAX_PLAYERS = 60;
const BASE_SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(self), geolocation=(), payment=()',
  'Content-Security-Policy-Report-Only': "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self' wss:; worker-src 'self' blob:; manifest-src 'self'",
};
function withSecurityHeaders(response, request) {
  if (response.webSocket || response.status === 101) return response;
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(BASE_SECURITY_HEADERS)) {
    if (!headers.has(name)) headers.set(name, value);
  }
  if (!headers.has('Strict-Transport-Security')) {
    headers.set('Strict-Transport-Security', 'max-age=31536000');
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
const json = (data, status = 200, headers = {}) => Response.json(data, {
  status,
  headers: { 'Cache-Control': 'private, no-store', ...BASE_SECURITY_HEADERS, ...headers },
});
async function readBoundedJson(request, maxBytes = 4096) {
  const declaredLength = Number(request.headers.get('Content-Length') || 0);
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) throw new Error('too_large');
  const reader = request.body?.getReader();
  if (!reader) return {};
  const chunks = [];
  let total = 0;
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
  if (!total) return {};
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder().decode(bytes));
}
const randomHex = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

export default {
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(Promise.allSettled([
      purgeExpiredRecordings(env),
      purgeExpiredAccountData(env),
    ]).then((results) => {
      for (let index = 0; index < results.length; index++) {
        const result = results[index];
        const task = index === 0 ? 'recordings' : 'account_data';
        if (result.status === 'rejected') {
          console.warn('Scheduled cleanup failed', {
            task,
            errorName: result.reason instanceof Error ? result.reason.name : 'UnknownError',
          });
        } else if (task === 'recordings' && result.value?.failed > 0) {
          console.warn('Scheduled recording cleanup partially failed', {
            failed: Number(result.value.failed),
            deleted: Number(result.value.deleted || 0),
          });
        } else if (task === 'recordings' && result.value?.skipped) {
          console.warn('Scheduled recording cleanup skipped because storage is not configured');
        }
      }
    }));
  },
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const pushResponse = await handlePushApi(request, env);
    if (pushResponse) return withSecurityHeaders(pushResponse, request);
    // The owner-only email migration route is implemented in account.js, but
    // education.js also owns /api/owner/*; dispatch this exact path first.
    if (url.pathname === '/api/owner/email-vault-migration') {
      const migrationResponse = await handleAccountApi(request, env);
      if (migrationResponse) return withSecurityHeaders(migrationResponse, request);
    }
    const educationResponse = await handleEducationApi(request, env, ctx);
    if (educationResponse) return withSecurityHeaders(educationResponse, request);
    const accountResponse = await handleAccountApi(request, env);
    if (accountResponse) return withSecurityHeaders(accountResponse, request);
    if (url.pathname === '/api/rooms' && request.method === 'POST') {
      let settings;
      try { settings = await readBoundedJson(request, 4096); }
      catch (error) { return json({ error: error?.message === 'too_large' ? 'request_too_large' : 'invalid_request' }, error?.message === 'too_large' ? 413 : 400); }
      if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return json({ error: 'invalid_request' }, 400);
      const allowedTypes = new Set(['say', 'match', 'build']);
      if (settings.types !== undefined && (!Array.isArray(settings.types) || settings.types.length > 3 || settings.types.some((type) => !allowedTypes.has(type)))) {
        return json({ error: 'room_settings_invalid' }, 400);
      }
      if (!await allowRateLimitedAction(env, request, 'ROOM_CREATE_LIMITER', 'room-create', 'room-create')) {
        return json({ error: 'rate_limited' }, 429, { 'Retry-After': '60' });
      }
      for (let i = 0; i < 20; i++) {
        const code = String(1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000));
        const token = await env.ROOMS.get(env.ROOMS.idFromName(code)).create(settings);
        if (token) return json({ code, token });
      }
      return json({ error: 'busy' }, 503);
    }
    const found = url.pathname.match(/^\/api\/rooms\/(\d{4})(\/ws)?$/);
    if (found) return withSecurityHeaders(await env.ROOMS.get(env.ROOMS.idFromName(found[1])).fetch(request), request);
    if (url.pathname.startsWith('/api/')) return json({ error: 'not found' }, 404);
    return withSecurityHeaders(await env.ASSETS.fetch(request), request);
  },
};

export class Room extends DurableObject {
  load() { return this.ctx.storage.get('game'); }

  async save(game) {
    await this.ctx.storage.put('game', game);
    // Finished rooms keep their result briefly, then release the code and storage.
    await this.ctx.storage.setAlarm(Date.now() + roomAlarmDelay(game.phase));
  }

  async create(input) {
    if (await this.load()) return null;
    const clamp = (v, min, max) => Math.min(max, Math.max(min, Math.round(Number(v)) || min));
    const teams = clamp(input.teams, 2, 4);
    const level = clamp(input.level, 1, 8);
    const meter = Object.hasOwn(METERS, input.meter) ? input.meter : '4/4';
    const bars = clamp(input.bars, 1, 2);
    const bpm = clamp(input.bpm, 40, 120);
    const rounds = clamp(input.rounds, 1, 5);
    const types = ['say', 'match', 'build'].filter((x) => input.types?.includes(x));
    if (!types.length) types.push('say');
    // "Say it" gives every team its own turn and rhythm; the others are played by all at once.
    const steps = [];
    for (let round = 1; round <= rounds; round++) {
      for (const kind of types) {
        if (kind === 'say') for (let turn = 0; turn < teams; turn++) steps.push({ kind, round, turn });
        else steps.push({ kind, round });
      }
    }
    const token = randomHex();
    await this.save({ token, level, meter, bars, bpm, rounds, steps, step: -1, phase: 'lobby', players: {}, scores: Array(teams).fill(0) });
    return token;
  }

  async fetch(request) {
    const game = await this.load();
    if (!game) return json({ error: 'no game' }, 404);
    if (request.headers.get('Upgrade') !== 'websocket') return json({ ok: true });

    const url = new URL(request.url);
    const role = url.searchParams.get('role');
    const token = url.searchParams.get('token') || '';
    let id = 'host';
    if (role === 'host') {
      if (token !== game.token) return json({ error: 'forbidden' }, 403);
    } else {
      if (!/^[0-9a-f]{24}$/.test(token)) return json({ error: 'bad request' }, 400);
      id = token;
      if (!game.players[id]) {
        const online = new Set(this.online(game));
        if (!canAdmitPlayer(game.players, online, MAX_PLAYERS)) return json({ error: 'full' }, 403);
        const name = (url.searchParams.get('name') || '').trim().slice(0, 16) || '?';
        game.players[id] = { name, team: assignTeam(game.players, online, game.scores.length) };
        await this.save(game);
      }
    }
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server, [id]);
    this.broadcast(game);
    return new Response(null, { status: 101, webSocket: client });
  }

  begin(game, step) {
    game.step = step;
    if (step >= game.steps.length) { game.phase = 'done'; return; }
    game.phase = 'question';
    game.startedAt = Date.now();
    game.pattern = generate(game, game.pattern);
    game.options = game.steps[step].kind === 'match' ? makeOptions(game.pattern, game) : null;
    for (const p of Object.values(game.players)) delete p.answer;
  }

  reveal(game) {
    game.phase = 'reveal';
    const online = new Set(this.online(game));
    game.scores = game.scores.map((score, team) => {
      const gain = averageTeamGain(game.players, team, online);
      return gain === null ? score : score + gain;
    });
  }

  online(game) {
    return Object.keys(game.players).filter((id) => this.ctx.getWebSockets(id).length);
  }

  async webSocketMessage(socket, raw) {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    const [id] = this.ctx.getTags(socket);
    const game = await this.load();
    if (!game) return;
    const step = game.steps[game.step];

    if (id === 'host') {
      if (msg.type === 'start' && game.phase === 'lobby' && Object.keys(game.players).length) this.begin(game, 0);
      else if (msg.type === 'judge' && game.phase === 'question' && step.kind === 'say' && [0, 50, 100, 150].includes(msg.points)) {
        game.scores[step.turn] += msg.points;
        game.phase = 'reveal';
      } else if (msg.type === 'reveal' && game.phase === 'question' && step.kind !== 'say') this.reveal(game);
      else if (msg.type === 'next' && game.phase === 'reveal') this.begin(game, game.step + 1);
      else if (msg.type === 'end') game.phase = 'done';
      else if (msg.type === 'leave') { await this.close(); return; }
      else return;
    } else {
      const player = game.players[id];
      if (!player) return;
      if (msg.type === 'leave') {
        // Keep an already-submitted answer for scoring; remove non-responders immediately.
        if (!player.answer) delete game.players[id];
      }
      else if (msg.type === 'answer' && game.phase === 'question' && step.kind !== 'say' && msg.step === game.step && !player.answer) {
        const correct = step.kind === 'match'
          ? Boolean(game.options[msg.choice]) && same(game.options[msg.choice], game.pattern)
          : Array.isArray(msg.pattern) && same(msg.pattern, game.pattern);
        // 100 for a right answer, up to 50 more for speed.
        const speed = Math.max(0, 1 - (Date.now() - game.startedAt) / 30000);
        player.answer = { correct, gain: correct ? 100 + Math.round(50 * speed) : 0 };
        if (this.online(game).every((p) => game.players[p].answer)) this.reveal(game);
      } else return;
    }
    await this.save(game);
    this.broadcast(game);
  }

  // Each person is sent only what they are allowed to see.
  broadcast(game) {
    const step = game.steps[game.step];
    const players = Object.values(game.players).map(({ name, team }) => ({ name, team }));
    const answered = Object.values(game.players).filter((p) => p.answer).length;
    for (const socket of this.ctx.getWebSockets()) {
      const [id] = this.ctx.getTags(socket);
      const me = game.players[id];
      if (id !== 'host' && !me) continue;
      const open = id === 'host' || step?.kind === 'say' || game.phase === 'reveal';
      try {
        socket.send(JSON.stringify({
          phase: game.phase, step: game.step, level: game.level, meter: game.meter, bars: game.bars, bpm: game.bpm, scores: game.scores, players, answered,
          rounds: game.rounds, round: step?.round, kind: step?.kind, turn: step?.turn,
          pattern: open ? game.pattern : null,
          options: game.options,
          you: me && { team: me.team, answered: Boolean(me.answer), correct: game.phase === 'reveal' && me.answer?.correct, gain: game.phase === 'reveal' ? me.answer?.gain || 0 : 0 },
        }));
      } catch { /* socket is closing */ }
    }
  }

  async webSocketClose(socket, code) {
    try { socket.close(code === 1005 || code === 1006 ? 1000 : code); } catch { /* already closed */ }
    // Keep the player's token/team so an accidental disconnect can reconnect
    // without silently moving them to another team. Offline non-responders are
    // excluded from scoring and do not consume one of the 60 live seats.
  }

  async close() {
    for (const socket of this.ctx.getWebSockets()) socket.close(1000, 'game over');
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  async alarm() { await this.close(); }
}
