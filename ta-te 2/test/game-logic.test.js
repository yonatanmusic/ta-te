import test from 'node:test';
import assert from 'node:assert/strict';
import { detectOnsets, score } from '../public/js/listen.js';
import { generate, METERS, CELLS, barTicks } from '../public/js/rhythm.js';
import { STAGES, countBars, loadRhythm, newFight, fire, outcome, starsFor } from '../public/js/battle-rules.js';
import { averageTeamGain } from '../src/room-scoring.js';
import { assignTeam, canAdmitPlayer, roomAlarmDelay, ACTIVE_ROOM_TTL, FINISHED_ROOM_TTL } from '../src/room-state.js';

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

test('microphone detector detects sustained syllable-like pulses', () => {
  const found = detectOnsets(framesWith([[0.5, 0.62], [1.5, 1.62]]));
  assert.equal(found.length, 2);
  assert.ok(Math.abs(found[0] - 0.5) < 0.04);
  assert.ok(Math.abs(found[1] - 1.5) < 0.04);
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
});

test('battle damage, victory and star thresholds remain coherent', () => {
  const start = newFight(1);
  const volley = fire(start, 'cannon', ['good', 'good'], 0, 1, 1);
  assert.equal(volley.tier, 'full');
  assert.equal(volley.fight.shield, 19);
  assert.equal(volley.fight.ship, 100);
  const defeated = { ...volley.fight, hull: 0 };
  assert.equal(outcome(defeated), 'won');
  assert.equal(starsFor({ turns: 1, accuracySum: 0.95 }), 3);
  assert.equal(starsFor({ turns: 1, accuracySum: 0.8 }), 2);
  assert.equal(starsFor({ turns: 1, accuracySum: 0.4 }), 1);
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


test('every campaign stage can generate valid rhythms for every guard and weapon', () => {
  for (let stage = 1; stage <= STAGES.length; stage++) {
    for (const weapon of ['cannon', 'blasters']) {
      for (const guard of ['learn', 'mix', 'master']) {
        for (let attempt = 0; attempt < 4; attempt++) {
          const loaded = loadRhythm(stage, weapon, guard);
          assert.equal(countBars(loaded.bar, loaded.meter), STAGES[stage - 1].bars[guard],
            `stage ${stage}, ${weapon}, ${guard}`);
          assert.ok(loaded.bar.length > 0);
          assert.ok(loaded.bar.every((id) => /^[a-z0-9]+$/.test(id)));
        }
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


test('room cleanup keeps active rooms available and expires finished rooms sooner', () => {
  assert.equal(roomAlarmDelay('lobby'), ACTIVE_ROOM_TTL);
  assert.equal(roomAlarmDelay('question'), ACTIVE_ROOM_TTL);
  assert.equal(roomAlarmDelay('done'), FINISHED_ROOM_TTL);
  assert.ok(FINISHED_ROOM_TTL < ACTIVE_ROOM_TTL);
});
