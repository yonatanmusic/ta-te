// The numbers of the battles. Change them here to make them easier or harder.
import { CELLS, METERS, barTicks, fillBar, syllableCount } from './rhythm.js';

// 30-level campaign: true beginners → academy dictation.
// Each planet has three guards: learn (slow/short), mix (medium + breathers), master (fast/longer).
const w = (figures, need) => ({ figures: figures.split(' '), need: need.split(' ') });

export const STAGES = [
  // Galaxy 1: First sips
  { meters: ['2/4','4/4'], bpm: {learn:50, mix:64, master:80}, fresh: ['q','h'], bars: {learn:1, mix:1, master:2}, weapons: {cannon: w('q h','q h'), blasters: w('q h','q h')} },
  { meters: ['2/4','4/4'], bpm: {learn:50, mix:64, master:80}, fresh: ['w'], bars: {learn:1, mix:1, master:2}, weapons: {cannon: w('q h w','w'), blasters: w('q h','q')} },
  { meters: ['2/4','4/4'], bpm: {learn:54, mix:68, master:84}, fresh: ['ee'], bars: {learn:1, mix:2, master:2}, weapons: {cannon: w('q h ee','ee'), blasters: w('q ee','ee')} },
  { meters: ['2/4','3/4','4/4'], bpm: {learn:56, mix:70, master:88}, fresh: ['qr'], bars: {learn:1, mix:2, master:2}, weapons: {cannon: w('q h qr','qr'), blasters: w('q ee qr','qr')} },
  { meters: ['3/4'], bpm: {learn:58, mix:72, master:90}, fresh: ['dh'], bars: {learn:1, mix:2, master:3}, weapons: {cannon: w('q h dh','dh'), blasters: w('q ee','ee')} },
  { meters: ['2/4','3/4','4/4'], bpm: {learn:60, mix:74, master:92}, fresh: ['qr','h','w','dh'], bars: {learn:2, mix:2, master:3}, weapons: {cannon: w('q h qr dh w','h w'), blasters: w('q ee qr','qr')} },
  // Galaxy 2: Splitting the beat
  { meters: ['2/4','4/4'], bpm: {learn:58, mix:72, master:90}, fresh: ['ssss'], bars: {learn:1, mix:2, master:2}, weapons: {cannon: w('q ee ssss','ssss'), blasters: w('ee ssss','ssss')} },
  { meters: ['2/4','4/4'], bpm: {learn:60, mix:74, master:92}, fresh: ['ess','sse'], bars: {learn:1, mix:2, master:3}, weapons: {cannon: w('q ee ess sse','ess sse'), blasters: w('ee ssss ess sse','ssss')} },
  { meters: ['2/4','4/4'], bpm: {learn:62, mix:76, master:94}, fresh: ['re'], bars: {learn:1, mix:2, master:2}, weapons: {cannon: w('q ee re','re'), blasters: w('q ee re','re')} },
  { meters: ['2/4','3/4','4/4'], bpm: {learn:64, mix:78, master:96}, fresh: ['dqe','edq'], bars: {learn:1, mix:2, master:3}, weapons: {cannon: w('q h dqe edq','dqe edq'), blasters: w('q ee dqe edq','dqe edq')} },
  { meters: ['2/4','4/4'], bpm: {learn:66, mix:80, master:98}, fresh: ['des','sde'], bars: {learn:1, mix:2, master:3}, weapons: {cannon: w('q ee des sde','des sde'), blasters: w('ee des sde','des')} },
  { meters: ['2/4','3/4','4/4'], bpm: {learn:68, mix:82, master:100}, fresh: ['syn'], bars: {learn:1, mix:2, master:3}, weapons: {cannon: w('q h syn','syn'), blasters: w('q ee syn','syn')} },
  // Galaxy 3: Flow and swing
  { meters: ['2/4','4/4'], bpm: {learn:64, mix:78, master:96}, fresh: ['ress','rsss'], bars: {learn:1, mix:2, master:3}, weapons: {cannon: w('q ee ress rsss','ress'), blasters: w('ee ress rsss','rsss')} },
  { meters: ['2/4','3/4','4/4'], bpm: {learn:66, mix:80, master:98}, fresh: ['tri'], bars: {learn:1, mix:2, master:3}, weapons: {cannon: w('q ee tri','tri'), blasters: w('q ee tri','tri')} },
  { meters: ['2/4','4/4'], bpm: {learn:68, mix:82, master:100}, fresh: ['tiq','tie'], bars: {learn:1, mix:2, master:3}, weapons: {cannon: w('q ee tiq tie','tiq'), blasters: w('q ee tie','tie')} },
  { meters: ['6/8'], bpm: {learn:60, mix:72, master:88}, fresh: ['cq','ceee','cqe'], bars: {learn:1, mix:2, master:2}, weapons: {cannon: w('cq cqe ch','cqe'), blasters: w('cq ceee','ceee')} },
  { meters: ['6/8'], bpm: {learn:62, mix:76, master:90}, fresh: ['cr','ceq'], bars: {learn:1, mix:2, master:3}, weapons: {cannon: w('cq cqe cr ceq','cr'), blasters: w('ceee cqe','ceee')} },
  { meters: ['9/8','12/8'], bpm: {learn:64, mix:78, master:92}, fresh: ['cdot','cree'], bars: {learn:1, mix:2, master:3}, weapons: {cannon: w('cq cqe cdot','cdot'), blasters: w('ceee cree','cree')} },
  // Galaxy 4: Strange worlds
  { meters: ['5/4'], bpm: {learn:70, mix:84, master:100}, fresh: ['q','h','dh'], bars: {learn:1, mix:2, master:3}, weapons: {cannon: w('q h dh','h'), blasters: w('q ee','ee')} },
  { meters: ['5/8'], bpm: {learn:72, mix:86, master:102}, fresh: ['cq','ceee'], bars: {learn:1, mix:2, master:3}, weapons: {cannon: w('q cq ceee cqe','cq'), blasters: w('q ceee','ceee')} },
  { meters: ['7/8'], bpm: {learn:74, mix:88, master:104}, fresh: ['cqe','ee'], bars: {learn:1, mix:2, master:3}, weapons: {cannon: w('q cqe ceee','cqe'), blasters: w('ee ssss ceee','ee')} },
  { meters: ['11/8','13/8'], bpm: {learn:76, mix:90, master:106}, fresh: ['ceee','cq'], bars: {learn:2, mix:3, master:4}, weapons: {cannon: w('ceee cq q','ceee'), blasters: w('cq ee','ee')} },
  { meters: ['15/8'], bpm: {learn:78, mix:92, master:108}, fresh: ['ssss','n8'], bars: {learn:2, mix:3, master:4}, weapons: {cannon: w('ceee ssss','ssss'), blasters: w('n8 ceee','n8')} },
  { meters: ['17/16'], bpm: {learn:70, mix:84, master:100}, fresh: ['x3','xd','x2'], bars: {learn:1, mix:2, master:3}, weapons: {cannon: w('q ee x3 xd x2','x3'), blasters: w('ssss x2 x3','x2')} },
  // Galaxy 5: The Academy (dictation-style)
  { meters: ['2/4','3/4','4/4'], bpm: {learn:72, mix:88, master:108}, fresh: ['q','ee','qr','h'], bars: {learn:2, mix:3, master:4}, weapons: {cannon: w('q h ee qr','qr'), blasters: w('q ee','ee')} },
  { meters: ['2/4','4/4'], bpm: {learn:76, mix:92, master:112}, fresh: ['ssss','re','ess'], bars: {learn:2, mix:3, master:4}, weapons: {cannon: w('ssss re ess','re'), blasters: w('ssss','ssss')} },
  { meters: ['2/4','3/4','4/4'], bpm: {learn:80, mix:96, master:116}, fresh: ['syn','dqe','tri'], bars: {learn:2, mix:3, master:4}, weapons: {cannon: w('syn dqe tri','syn'), blasters: w('tri','tri')} },
  { meters: ['6/8','9/8'], bpm: {learn:70, mix:84, master:100}, fresh: ['cq','ceee','cdot'], bars: {learn:2, mix:3, master:4}, weapons: {cannon: w('cq ceee cdot','cdot'), blasters: w('ceee','ceee')} },
  { meters: ['5/8','7/8','11/8'], bpm: {learn:74, mix:90, master:108}, fresh: ['ceee','cqe','ssss'], bars: {learn:2, mix:3, master:4}, weapons: {cannon: w('ceee cqe ssss','ceee'), blasters: w('ssss ceee','ssss')} },
  { meters: ['4/4','6/8','7/8'], bpm: {learn:80, mix:96, master:120}, fresh: ['syn','tri','ssss','ceee'], bars: {learn:3, mix:4, master:4}, weapons: {cannon: w('syn tri ssss','syn'), blasters: w('ceee ssss','ceee')} },
].map((s, i) => ({ ...s, hull: 120 + i * 3, hit: 18 + Math.floor(i / 5) }));

export const WEAPONS = { cannon: { shield: 36, hull: 16 }, blasters: { shield: 8, hull: 38 } };
export const SHIELD = 55;
export const full = (stage) => ({ shield: SHIELD, hull: STAGES[stage - 1].hull, ship: 100 });

export const countBars = (pattern, meter) => {
  if (!METERS[meter]) throw new RangeError(`Unknown meter: ${meter}`);
  const ticks = pattern.reduce((total, id) => {
    if (!CELLS[id]) throw new RangeError(`Unknown rhythm cell: ${id}`);
    return total + CELLS[id].len;
  }, 0);
  const length = barTicks(meter);
  if (!ticks || ticks % length !== 0) {
    throw new RangeError(`Rhythm length (${ticks} ticks) is not a whole number of ${meter} bars`);
  }
  return ticks / length;
};

export function newFight(stage) {
  return { stage, hull: STAGES[stage - 1].hull, shield: SHIELD, ship: 100, turns: 0, hit: 0, notes: 0, accuracySum: 0 };
}

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const isRest = (id) => CELLS[id].parts.every((p) => p < 0);

// One bar (or more) for the chosen guard and weapon.
function canFillGroup(lengths, target) {
  const reachable = new Set([0]);
  for (let at = 0; at < target; at++) {
    if (!reachable.has(at)) continue;
    for (const len of lengths) if (at + len <= target) reachable.add(at + len);
  }
  return reachable.has(target);
}

export function loadRhythm(number, weapon, guard = 'mix', previous) {
  const stage = STAGES[number - 1];
  const { figures, need } = stage.weapons[weapon];
  const lengths = [...new Set(figures.map((id) => CELLS[id].len))];
  const meters = stage.meters.filter((name) => METERS[name].groups.every((group) => canFillGroup(lengths, group)));
  if (!meters.length) throw new Error(`No playable meter for stage ${number}, ${weapon}`);
  const bars = stage.bars[guard] || 2;
  for (let tries = 0; ; tries++) {
    const meter = pick(meters);
    let bar = [];
    for (let b = 0; b < bars; b++) {
      const one = fillBar(figures, meter);
      if (one) bar.push(...one);
    }
    if (!bar.length) continue;
    if (tries < 400) {
      if (isRest(bar[0])) continue;
      if (bar.some((id, i) => isRest(id) && bar[i + 1] && isRest(bar[i + 1]))) continue;
      const ticks = bar.reduce((n, id) => n + CELLS[id].len, 0);
      if (syllableCount(bar) > Math.max(16, ticks / 4) && number < 20) continue;
      if (!bar.some((id) => need.includes(id)) && tries < 200) continue;
      if (bar.join() === previous?.join()) continue;
    }
    return { bar, meter, bpm: stage.bpm[guard] || stage.bpm.mix };
  }
}

// Percent scoring on the whole phrase. Longer = more rewarding.
export function fire(fight, weapon, results, extra = 0, power = 1, bars = 1, stance = 'attack') {
  const f = { ...fight };
  const max = full(f.stage);
  const n = results.length || 1;
  const good = results.filter((s) => s === 'good').length;
  const partial = results.filter((s) => s === 'early' || s === 'late').length;
  const raw = (good + partial * 0.5) / n;
  const missed = results.filter((s) => s === 'missed').length;
  // Extra noises weaken the shot, they do not cancel a phrase that was said.
  const accuracy = Math.max(0, raw - Math.min(0.28, extra * 0.06));
  f.accuracySum += accuracy;
  f.turns += 1;
  f.notes += n;

  let tier = 'miss';
  if (accuracy >= 0.9) tier = 'full';
  else if (accuracy >= 0.75) tier = 'normal';
  else if (accuracy >= 0.55) tier = 'graze';
  if (stance !== 'defend' && missed === 0 && n > 0 && tier === 'miss') tier = 'graze';

  const base = weapon === 'cannon' ? (f.shield > 0 ? WEAPONS.cannon.shield : WEAPONS.cannon.hull) : (f.shield > 0 ? WEAPONS.blasters.shield : WEAPONS.blasters.hull);
  const lengthBonus = bars >= 4 ? 2.2 : bars >= 3 ? 1.6 : bars >= 2 ? 1.25 : 1;
  const strength = tier === 'full' ? 1 : tier === 'normal' ? 0.7 : tier === 'graze' ? 0.4 : 0;
  let damage = 0;
  let onShield = f.shield > 0;
  if (stance !== 'defend') {
    damage = Math.ceil(base * strength * power * lengthBonus);
    if (onShield) f.shield = Math.max(0, f.shield - damage);
    else f.hull = Math.max(0, f.hull - damage);
    f.hit += strength * n;
  }
  const shots = [{ status: tier, damage, onShield, shield: f.shield, hull: f.hull }];

  f.raised = !f.shieldBack && f.hull > 0 && f.hull <= max.hull / 2;
  if (f.raised) { f.shield = 30; f.shieldBack = true; }

  const hit = STAGES[f.stage - 1].hit;
  if (stance === 'defend') {
    const block = tier === 'full' ? 1 : tier === 'normal' ? 0.7 : tier === 'graze' ? 0.35 : 0;
    f.incoming = Math.round(hit * (1 - block));
    f.ship = Math.max(0, f.ship - f.incoming);
    const poke = tier === 'full' ? Math.ceil(10 * power) : 0;
    if (poke) {
      if (f.shield > 0) f.shield = Math.max(0, f.shield - poke);
      else f.hull = Math.max(0, f.hull - poke);
    }
    shots[0].damage = poke;
    shots[0].shield = f.shield;
    shots[0].hull = f.hull;
  } else {
    const back = tier === 'full' ? 0 : tier === 'normal' ? 0.15 : tier === 'graze' ? 0.55 : 1;
    f.incoming = f.hull <= 0 ? 0 : Math.round(hit * back);
    f.ship = Math.max(0, f.ship - f.incoming);
  }

  return { fight: f, shots, accuracy, tier, bars, stance };
}

export const outcome = (f) => (f.hull <= 0 ? 'won' : f.ship <= 0 ? 'lost' : null);
export const starsFor = (f) => {
  const a = f.turns ? f.accuracySum / f.turns : 0;
  return a >= 0.92 ? 3 : a >= 0.78 ? 2 : 1;
};
