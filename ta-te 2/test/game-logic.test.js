import test from 'node:test';
import assert from 'node:assert/strict';
import { detectOnsets, score } from '../public/js/listen.js';
import { generate, METERS, CELLS, barTicks } from '../public/js/rhythm.js';
import { play } from '../public/js/audio.js';
import { STAGES, countBars, loadRhythm, scoreGuardian, starsFor } from '../public/js/battle-rules.js';
import { averageTeamGain } from '../src/room-scoring.js';
import { assignTeam, canAdmitPlayer, roomAlarmDelay, ACTIVE_ROOM_TTL, FINISHED_ROOM_TTL } from '../src/room-state.js';
import { GUARDIANS, guardianFor, planetLook } from '../public/js/battle-art.js';

function noisyFrames(pulses = [], duration = 4, hop = 0.01, floor = 0.008, transient = null) {
  const frames = [];
  const count = Math.round(duration / hop);
  for (let i = 0; i <= count; i++) {
    const t = i * hop;
    const variation = 1 + 0.10 * Math.sin(i * 12.9898) + 0.05 * Math.sin(i * 4.1414);
    const envelope = pulses.reduce((peak, [start, end]) => {
      const centre = (start + end) / 2;
      const half = (end - start) / 2;
      return Math.max(peak, Math.max(0, 1 - Math.abs(t - centre) / half));
    }, 0);
    const speech = envelope * (pulses.amplitude || 0);
    const bump = transient && t >= transient[0] && t <= transient[1] ? transient[2] : 0;
    frames.push({ t, e: floor * variation + speech + bump });
  }
  return frames;
}

function framesWith(pulses = [], duration = 4, hop = 0.01, noise = 0.001) {
  const frames = [];
  for (let i = 0; i <= duration / hop; i++) {
    const t = i * hop;
    const pulse = pulses.some(([start, end]) => t >= start && t <= end);
    frames.push({ t, e: pulse ? 0.05 : noise });
  }
  return frames;
}

test('microphone detector ignores silence and steady background noise', () => {
  assert.deepEqual(detectOnsets(framesWith([], 3, 0.01, 0)), []);
  assert.deepEqual(detectOnsets(framesWith([], 3, 0.01, 0.012)), []);
});

test('microphone detector rejects a brief isolated transient', () => {
  const frames = framesWith([], 3);
  frames[100].e = 0.09;
  assert.deepEqual(detectOnsets(frames), []);
});

test('microphone detector recovers quiet voices above a low noise floor', () => {
  const pulses = [[0.5, 0.62], [1.5, 1.62]];
  pulses.amplitude = 0.009;
  const found = detectOnsets(noisyFrames(pulses, 3, 0.01, 0.003));
  assert.equal(found.length, 2);
  assert.ok(Math.abs(found[0] - 0.56) < 0.06);
  assert.ok(Math.abs(found[1] - 1.56) < 0.06);
});

test('microphone detector finds voices over moderate noisy backgrounds', () => {
  const pulses = [[0.5, 0.62], [1.5, 1.62]];
  pulses.amplitude = 0.018;
  const found = detectOnsets(noisyFrames(pulses, 3, 0.01, 0.008));
  assert.equal(found.length, 2);
});

test('microphone detector rejects brief noise bursts in a noisy room', () => {
  const frames = noisyFrames([], 3, 0.01, 0.008, [1.5, 1.54, 0.025]);
  assert.deepEqual(detectOnsets(frames), []);
});

test('microphone detector handles quiet speech across several background levels', () => {
  const cases = [
    { floor: 0.002, amplitude: 0.006 },
    { floor: 0.004, amplitude: 0.008 },
    { floor: 0.008, amplitude: 0.015 },
    { floor: 0.010, amplitude: 0.018 },
  ];
  for (const { floor, amplitude } of cases) {
    const pulses = [[0.5, 0.64], [1.5, 1.64], [2.5, 2.64]];
    pulses.amplitude = amplitude;
    const found = detectOnsets(noisyFrames(pulses, 3.2, 0.01, floor));
    assert.equal(found.length, 3, `floor=${floor}, amplitude=${amplitude}, found=${found}`);
  }
});

test('microphone detector detects sustained syllable-like pulses', () => {
  const found = detectOnsets(framesWith([[0.5, 0.62], [1.5, 1.62]]));
  assert.equal(found.length, 2);
  assert.ok(Math.abs(found[0] - 0.5) < 0.04);
  assert.ok(Math.abs(found[1] - 1.5) < 0.04);
});

test('microphone detector keeps consecutive Stage 23 32nd-note onsets', () => {
  const spacing = 60 / 72 / 12 * 1.5; // 32nd-note spacing at 72 BPM
  const pulses = Array.from({ length: 8 }, (_, i) => {
    const start = 0.4 + i * spacing;
    return [start, start + 0.072];
  });
  const found = detectOnsets(framesWith(pulses, 1.5, 0.006, 0.001));
  assert.equal(found.length, 8, `expected eight fast onsets, got ${found}`);
  found.forEach((time, i) => {
    assert.ok(Math.abs(time - pulses[i][0]) < 0.035,
      `onset ${i + 1} was ${time}, expected near ${pulses[i][0]}`);
  });
});

test('timing scorer gives full credit for consistently delayed correct notes', () => {
  const result = score([1, 2, 3], [1.06, 2.06, 3.06]);
  assert.deepEqual(result.results.map((item) => item.status), ['good', 'good', 'good']);
  assert.equal(result.extra, 0);
  assert.equal(result.stars, 3);
});

test('timing scorer reports missed and extra notes', () => {
  const result = score([1, 2, 3], [1.06, 3.06, 4.06]);
  assert.equal(result.results.filter((item) => item.status === 'missed').length, 1);
  assert.equal(result.extra, 1);
});

test('campaign bar count uses note duration and the selected meter', () => {
  assert.equal(countBars(['q', 'q', 'q', 'q'], '4/4'), 1);
  assert.equal(countBars(['h', 'h', 'h', 'h'], '4/4'), 2);
  assert.equal(countBars(['q', 'cq'], '5/8'), 1);
  assert.equal(countBars(['q', 'cq', 'q', 'cq'], '5/8'), 2);
  assert.throws(() => countBars(['q'], '4/4'), /not a whole number/);
  assert.throws(() => countBars(['not-a-cell'], '4/4'), /Unknown rhythm cell/);
});

test('campaign stages retain the full thirty-planet structure without equipment choices', () => {
  assert.equal(STAGES.length, 30);
  assert.ok(STAGES.every((stage) => typeof stage.figures === 'string' && stage.figures.length > 0));
  assert.ok(STAGES.every((stage) => typeof stage.need === 'string' && stage.need.length > 0));
  assert.ok(STAGES.every((stage) => !Object.hasOwn(stage, 'weapons')));
});

test('guardian blessing rewards accurate rhythms and mistakes cool the teacup', () => {
  const start = { warmth: 100, blessing: 0, turns: 0, accuracySum: 0 };
  const perfect = scoreGuardian(start, [{status:'good'},{status:'good'},{status:'good'},{status:'good'}]);
  assert.equal(perfect.accuracy, 1);
  assert.ok(perfect.blessing > 0);
  assert.equal(perfect.warmth, 100);
  const mistake = scoreGuardian(perfect, [{status:'good'},{status:'missed'},{status:'early'},{status:'good'}], 1);
  assert.ok(mistake.warmth < perfect.warmth);
  assert.ok(mistake.blessing > perfect.blessing);
  const frozen = scoreGuardian({ ...start, warmth: 8 }, [{status:'missed'},{status:'missed'},{status:'late'}], 2);
  assert.equal(frozen.warmth, 0);
  assert.equal(starsFor({turns:1, accuracySum:0.95}),3);
  assert.equal(starsFor({turns:1, accuracySum:0.8}),2);
  assert.equal(starsFor({turns:1, accuracySum:0.4}),1);
});

test('multiplayer scoring excludes disconnected players who never answered', () => {
  const players = {
    onlineWinner: { team: 0, answer: { gain: 120 } },
    onlineMiss: { team: 0 },
    offlineNoAnswer: { team: 0 },
    offlineAnswered: { team: 0, answer: { gain: 90 } },
    otherTeam: { team: 1, answer: { gain: 150 } },
  };
  const online = new Set(['onlineWinner', 'onlineMiss']);
  assert.equal(averageTeamGain(players, 0, online), 70);
  assert.equal(averageTeamGain(players, 1, online), 150);
  assert.equal(averageTeamGain({ offlineNoAnswer: { team: 0 } }, 0, new Set()), null);
});


test('every campaign stage generates valid guardian rhythms for each difficulty', () => {
  for (let stage = 1; stage <= STAGES.length; stage++) {
    for (const guard of ['learn', 'mix', 'master']) {
      for (let attempt = 0; attempt < 4; attempt++) {
        const loaded = loadRhythm(stage, guard);
        assert.equal(countBars(loaded.bar, loaded.meter), STAGES[stage - 1].bars[guard],
          `stage ${stage}, ${guard}`);
        assert.ok(loaded.bar.length > 0);
        assert.ok(loaded.bar.every((id) => /^[a-z0-9]+$/.test(id)));
      }
    }
  }
});


test('all practice meters and levels generate complete playable bars', () => {
  for (const meter of Object.keys(METERS)) {
    for (let level = 1; level <= 8; level++) {
      for (let attempt = 0; attempt < 3; attempt++) {
        const pattern = generate({ level, meter, bars: 2 });
        const ticks = pattern.reduce((sum, id) => sum + (id && id.length ? (CELLS[id].len) : 0), 0);
        assert.equal(ticks, barTicks(meter) * 2, `level ${level}, meter ${meter}`);
        assert.ok(pattern.every((id) => typeof id === 'string' && id.length > 0));
      }
    }
  }
});


test('60-player room simulation balances teams and enforces the online capacity', () => {
  const players = {};
  const online = new Set();
  const teams = 4;
  for (let i = 0; i < 60; i++) {
    assert.equal(canAdmitPlayer(players, online, 60), true);
    const id = `p${i}`;
    const team = assignTeam(players, online, teams);
    players[id] = { team };
    online.add(id);
  }
  assert.equal(canAdmitPlayer(players, online, 60), false);
  assert.deepEqual(
    Array.from({ length: teams }, (_, team) => [...online].filter((id) => players[id].team === team).length),
    [15, 15, 15, 15],
  );
  // Ten disconnected non-responders no longer consume live seats.
  for (let i = 0; i < 10; i++) online.delete(`p${i}`);
  assert.equal(canAdmitPlayer(players, online, 60), true);
  const newcomer = assignTeam(players, online, teams);
  assert.equal(newcomer, 0);
});

test('60-player scoring simulation preserves submitted answers from disconnected players', () => {
  const players = {};
  const online = new Set();
  for (let i = 0; i < 60; i++) {
    const id = `p${i}`;
    players[id] = { team: i % 4 };
    if (i % 5 !== 0) online.add(id);
    if (i % 3 === 0) players[id].answer = { gain: i % 2 ? 150 : 0 };
  }
  for (let team = 0; team < 4; team++) {
    const gain = averageTeamGain(players, team, online);
    assert.ok(Number.isInteger(gain));
    assert.ok(gain >= 0 && gain <= 150);
  }
});



test('campaign stages 19–24 survive high-volume generation in unusual meters', () => {
  for (let stage = 19; stage <= 24; stage++) {
    const definition = STAGES[stage - 1];
    for (const guard of ['learn', 'mix', 'master']) {
      for (let attempt = 0; attempt < 80; attempt++) {
        const loaded = loadRhythm(stage, guard);
        assert.ok(definition.meters.includes(loaded.meter), `stage ${stage}: unexpected meter ${loaded.meter}`);
        assert.equal(countBars(loaded.bar, loaded.meter), definition.bars[guard],
          `stage ${stage}, ${guard}, attempt ${attempt}`);
        assert.ok(loaded.bar.some((id) => definition.need.split(' ').includes(id)),
          `stage ${stage}, ${guard}: required figure missing`);
        assert.ok(loaded.bar.every((id) => CELLS[id]), `stage ${stage}: unknown cell`);
      }
    }
  }
});

test('mixed and unusual meters reject incomplete or overfilled phrases', () => {
  for (const meter of ['5/4', '5/8', '7/8', '11/8', '13/8', '15/8', '17/16']) {
    const length = barTicks(meter);
    assert.throws(() => countBars(['q'], meter), /not a whole number/);
    assert.equal(countBars(generate({ level: 8, meter, bars: 4 }), meter), 4);
    assert.equal(countBars(generate({ level: 8, meter, bars: 1 }), meter), 1);
    assert.ok(length > 0);
  }
});

test('60-player round simulation handles disconnects, retained answers, and repeated submissions', () => {
  const players = {};
  const online = new Set();
  const scores = [0, 0, 0, 0];
  for (let i = 0; i < 60; i++) {
    const id = `p${i}`;
    players[id] = { team: i % 4 };
    online.add(id);
  }

  // All clients submit at most once; a subset disconnects before the round resolves.
  for (let i = 0; i < 60; i++) {
    const id = `p${i}`;
    players[id].answer = { gain: i % 3 === 0 ? 120 : 0 };
    if (i % 7 === 0) online.delete(id);
  }
  const submitted = Object.fromEntries(Object.entries(players).map(([id, player]) =>
    [id, player.answer?.gain]));
  // A reconnect restores the same identity/team and must not replace an existing answer.
  for (let i = 0; i < 60; i += 7) online.add(`p${i}`);
  for (let team = 0; team < 4; team++) {
    const gain = averageTeamGain(players, team, online);
    assert.ok(Number.isInteger(gain) && gain >= 0 && gain <= 120);
    scores[team] += gain;
  }
  assert.deepEqual(Object.fromEntries(Object.entries(players).map(([id, player]) =>
    [id, player.answer?.gain])), submitted);
  assert.ok(scores.every((score) => score > 0));
  assert.equal(Object.keys(players).length, 60);
});

test('quiet speech remains detectable with a slowly changing noisy floor', () => {
  const frames = [];
  for (let i = 0; i <= 400; i++) {
    const t = i * 0.01;
    const floor = 0.004 + 0.0015 * (0.5 + 0.5 * Math.sin(t * 1.7));
    const voice = [[0.5, 0.66], [1.5, 1.66], [2.5, 2.66]].reduce((n, [a, b]) =>
      n + (t >= a && t <= b ? 0.007 : 0), 0);
    const fluctuation = 1 + 0.12 * Math.sin(i * 7.31) + 0.08 * Math.sin(i * 2.17);
    frames.push({ t, e: floor * fluctuation + voice });
  }
  const found = detectOnsets(frames);
  assert.equal(found.length, 3);
  assert.ok(found.every((time, i) => Math.abs(time - (0.58 + i)) < 0.08));
});

test('room cleanup keeps active rooms available and expires finished rooms sooner', () => {
  assert.equal(roomAlarmDelay('lobby'), ACTIVE_ROOM_TTL);
  assert.equal(roomAlarmDelay('question'), ACTIVE_ROOM_TTL);
  assert.equal(roomAlarmDelay('done'), FINISHED_ROOM_TTL);
  assert.ok(FINISHED_ROOM_TTL < ACTIVE_ROOM_TTL);
});


test('all thirty planets have their own named guardian and distinct visual design', () => {
  assert.equal(GUARDIANS.length, 30);
  assert.equal(new Set(GUARDIANS.map((g) => g.name)).size, 30);
  assert.equal(new Set(GUARDIANS.map((g) => g.art)).size, 30);
  assert.equal(new Set(GUARDIANS.map((g) => g.color)).size, 30);
  for (let stage = 1; stage <= 30; stage++) {
    assert.equal(guardianFor(stage), GUARDIANS[stage - 1]);
    const look = planetLook(stage);
    assert.ok(look.color && look.light && look.accent);
    assert.ok(look.pattern >= 0 && look.pattern <= 5);
  }
});

test('planet stars remain a three-star best result rather than a replay counter', () => {
  assert.equal(starsFor({ turns: 3, accuracySum: 2.85 }), 3);
  assert.equal(starsFor({ turns: 3, accuracySum: 2.4 }), 2);
  assert.equal(starsFor({ turns: 3, accuracySum: 1.8 }), 1);
});

test('the eighth plus dotted quarter figure reads ta-te-a with no blank syllable', async () => {
  const { slots, WORDS } = await import('../public/js/rhythm.js');
  const words = slots('edq').map((s) => (s.key === 'hold' ? '-a' : WORDS.en[s.key]));
  assert.deepEqual(words, ['ta', 'te', '-a']);
  assert.ok(slots('edq').every((s) => s.key === 'hold' || WORDS.he[s.key]));
});

test('sign-up accepts ordinary email addresses and still rejects malformed ones', async () => {
  const { validEmail } = await import('../src/account.js');
  for (const ok of ['', 'yoni@gmail.com', 'mark@x.com', 'teacher@school.org.il', 'sara.s@example.co']) assert.equal(validEmail(ok), true, ok);
  for (const bad of ['plain', 'a@b', '@x.com', 'a b@x.com', 'a@@x.com']) assert.equal(validEmail(bad), false, bad);
});

test('Listen sustains a half note for its full written duration', () => {
  const originalWindow = globalThis.window;
  const originalRaf = globalThis.requestAnimationFrame;
  const originalCancelRaf = globalThis.cancelAnimationFrame;
  const gainNodes = [];
  class Param {
    constructor() { this.events = []; }
    setValueAtTime(value, time) { this.events.push({ kind: 'set', value, time }); }
    exponentialRampToValueAtTime(value, time) { this.events.push({ kind: 'ramp', value, time }); }
  }
  class Node {
    constructor() {
      this.frequency = new Param();
      this.gain = new Param();
    }
    connect() { return this; }
    start() {}
    stop() {}
  }
  class FakeAudioContext {
    constructor() { this.currentTime = 1; this.state = 'running'; this.destination = {}; }
    createOscillator() { return new Node(); }
    createGain() { const node = new Node(); gainNodes.push(node.gain); return node; }
    resume() {}
  }
  globalThis.window = { AudioContext: FakeAudioContext };
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  try {
    const playback = play(['h'], { meter: '4/4', bpm: 60, sound: true });
    const sustained = gainNodes.find((gain) => gain.events.some((event) => event.kind === 'set' && event.value === 0.4));
    assert.ok(sustained, 'expected a sustained rhythm-note envelope');
    const start = sustained.events[0].time;
    const end = sustained.events.at(-1).time;
    assert.ok(Math.abs((end - start) - 2) < 0.0001, `expected 2 seconds, got ${end - start}`);
    playback.stop();
  } finally {
    if (originalWindow === undefined) delete globalThis.window; else globalThis.window = originalWindow;
    if (originalRaf === undefined) delete globalThis.requestAnimationFrame; else globalThis.requestAnimationFrame = originalRaf;
    if (originalCancelRaf === undefined) delete globalThis.cancelAnimationFrame; else globalThis.cancelAnimationFrame = originalCancelRaf;
  }
});
