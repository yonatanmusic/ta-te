// The numbers of the battles. Change them here to make them easier or harder.
import { CELLS, METERS, barTicks } from './rhythm.js';

// Each weapon lists the figures it can ask for, and at least one of `need`.
const w = (figures, need, meters = ['4/4']) => ({ figures: figures.split(' '), need: need.split(' '), meters });

export const STAGES = [
  { bpm: 70, hull: 100, hit: 20, fresh: 'q h ee', cannon: w('q h', 'h'), blasters: w('q ee', 'ee') },
  { bpm: 70, hull: 110, hit: 21, fresh: 'qr dh w', cannon: w('q h qr dh w', 'dh w qr'), blasters: w('q ee qr', 'qr') },
  { bpm: 60, hull: 115, hit: 21, fresh: 'ssss ess sse', cannon: w('q ee ess sse', 'ess sse'), blasters: w('ee ssss ess sse', 'ssss') },
  { bpm: 65, hull: 120, hit: 22, fresh: 'syn dqe des sde', cannon: w('q h syn dqe', 'syn dqe'), blasters: w('q ee des sde syn', 'des sde syn') },
  { bpm: 60, hull: 120, hit: 22, fresh: 're ress rsss', cannon: w('q ee re', 're'), blasters: w('q ee ress rsss', 'ress rsss') },
  { bpm: 65, hull: 125, hit: 23, fresh: 'tri tiq tie', cannon: w('q ee tiq tie', 'tiq tie'), blasters: w('q ee tri', 'tri') },
  { bpm: 60, hull: 130, hit: 23, fresh: 'cq ceee cqe', cannon: w('cq cqe ceee', 'ceee cqe', ['6/8']), blasters: w('q ee cq ceee cqe', 'ceee cqe', ['5/8', '7/8']) },
];
// Damage done by a whole bar said perfectly, however many syllables it has.
export const WEAPONS = { cannon: { shield: 32, hull: 14 }, blasters: { shield: 6, hull: 34 } };
export const SHIELD = 50;
export const full = (stage) => ({ shield: SHIELD, hull: STAGES[stage - 1].hull, ship: 100, heat: 100 });

export function newFight(stage) {
  return { stage, hull: STAGES[stage - 1].hull, shield: SHIELD, ship: 100, heat: 0, shieldBack: false, overheated: false, turns: 0, hit: 0, notes: 0 };
}

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const isRest = (id) => CELLS[id].parts.every((p) => p < 0);

// One bar for the chosen weapon.
export function loadRhythm(stage, weapon, previous) {
  const { figures, need, meters } = STAGES[stage - 1][weapon];
  for (;;) {
    const meter = pick(meters);
    let bar = [];
    if (METERS[meter].pool === 'mixed') bar = METERS[meter].groups.map((g) => pick(figures.filter((id) => CELLS[id].len === g)));
    else {
      let left = barTicks(meter);
      while (left > 0) {
        const id = pick(figures.filter((f) => CELLS[f].len <= left));
        bar.push(id);
        left -= CELLS[id].len;
      }
    }
    if (isRest(bar[0]) || bar.some((id, i) => isRest(id) && bar[i + 1] && isRest(bar[i + 1]))) continue;
    // No more than ten syllables, so a bar stays readable on a small phone.
    if (bar.reduce((n, id) => n + CELLS[id].parts.filter((p) => p > 0).length, 0) > 10) continue;
    if (bar.some((id) => need.includes(id)) && bar.join() !== previous?.join()) return { bar, meter };
  }
}

// results: one 'good' | 'early' | 'late' | 'missed' per syllable.
export function fire(fight, weapon, results, extra = 0, power = 1) {
  const f = { ...fight };
  const max = full(f.stage);
  const n = results.length;
  const shots = results.map((status) => {
    const strength = status === 'good' ? 1 : status === 'missed' ? 0 : 0.5;
    f.heat = Math.max(0, Math.min(max.heat, f.heat + (status === 'missed' ? 90 : status === 'good' ? -30 : 20) / n));
    const onShield = f.shield > 0;
    const damage = Math.ceil(((onShield ? WEAPONS[weapon].shield : WEAPONS[weapon].hull) * strength * power) / n);
    if (onShield) f.shield = Math.max(0, f.shield - damage);
    else f.hull = Math.max(0, f.hull - damage);
    f.hit += strength;
    f.notes += 1;
    return { status, damage, onShield, shield: f.shield, hull: f.hull };
  });
  f.heat = Math.round(Math.min(max.heat, f.heat + extra * 8));
  f.turns += 1;
  const accuracy = Math.max(0, shots.reduce((t, s) => t + (s.status === 'good' ? 1 : s.status === 'missed' ? 0 : 0.5), 0) - extra * 0.4) / n;
  // Halfway down, the rival raises its shield again, once.
  f.raised = !f.shieldBack && f.hull > 0 && f.hull <= max.hull / 2;
  if (f.raised) { f.shield = 35; f.shieldBack = true; }
  f.overheated = f.heat >= max.heat;
  // Accurate rhythm also steers the ship out of the way.
  const hit = STAGES[f.stage - 1].hit;
  f.incoming = f.hull <= 0 ? 0 : f.overheated ? hit + 8 : Math.round(hit * (1 - accuracy * 0.75));
  f.ship = Math.max(0, f.ship - f.incoming);
  if (f.overheated) f.heat = 35; // the boiler vents, at the price of a full hit
  return { fight: f, shots, accuracy };
}

export const outcome = (f) => (f.hull <= 0 ? 'won' : f.ship <= 0 ? 'lost' : null);
export const starsFor = (f) => { const a = f.notes ? f.hit / f.notes : 0; return a >= 0.9 ? 3 : a >= 0.7 ? 2 : 1; };
