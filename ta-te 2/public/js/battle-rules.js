// The numbers of the battles. Change them here to make them easier or harder.
import { CELLS, fillBar, syllableCount } from './rhythm.js';

// The campaign, from common time signatures to strange ones.
// Each weapon lists its figures and at least one of `need`. bpm counts quarter
// notes, except in 6/8, 9/8 and 12/8 where it counts dotted quarters.
const w = (figures, need) => ({ figures: figures.split(' '), need: need.split(' ') });
const stage = (meters, bpm, fresh, cannon, blasters) => ({ meters: meters.split(' '), bpm, fresh: fresh.split(' '), cannon, blasters });
const COMPOUND = () => [w('cq cqe ch ceq cr', 'cqe ch ceq'), w('cq ceee cqe ceq cree', 'ceee')];
const MIXED = () => [w('q ee h cq cqe', 'cq cqe'), w('q ee ssss cq ceee cqe ceq', 'ceee')];

export const STAGES = [
  stage('2/4 4/4', 60, 'q h ee', w('q h', 'q h'), w('q ee', 'ee')),
  stage('3/4', 66, 'q h dh', w('q h dh', 'h dh'), w('q ee', 'ee')),
  stage('2/4 3/4 4/4', 72, 'qr dh w', w('q h qr dh w', 'qr dh w h'), w('q ee qr', 'qr')),
  stage('2/4 4/4', 63, 'ssss ess sse', w('q ee ess sse', 'ess sse'), w('ee ssss ess sse', 'ssss')),
  stage('2/4 3/4 4/4', 76, 'syn dqe des sde', w('q h syn dqe', 'syn dqe'), w('q ee des sde syn', 'des sde syn')),
  stage('2/4 4/4', 66, 're ress rsss', w('q ee re', 're'), w('q ee ress rsss', 'ress rsss')),
  stage('3/4 4/4', 80, 'tri tiq tie', w('q ee tiq tie', 'tiq tie q'), w('q ee tri', 'tri')),
  stage('6/8', 60, 'cq ceee cqe', ...COMPOUND()),
  stage('9/8 12/8', 66, 'ceq cree crre cdot', w('cq cqe ch ceq crre', 'ceq crre'), w('ceee cqe cree cdot', 'cree cdot')),
  stage('2/4', 44, 'n8 nm nf na nb', w('q ee na nb', 'na nb'), w('ee ssss n8 nm nf', 'n8 nm nf')),
  stage('2/4', 46, 'r1 r2 r3', w('q ee r2 nb', 'r2'), w('ee r1 r2 r3 nm', 'r1 r3')),
  stage('5/4', 84, 'q h dh', w('q h dh qr', 'h dh'), w('q ee ssss tri', 'ee')),
  stage('5/8', 80, 'cq ceee cqe', ...MIXED()),
  stage('7/8', 84, 'cqe ceee ee', ...MIXED()),
  stage('11/8', 88, 'ceee cq ee', ...MIXED()),
  stage('13/8', 92, 'ceee cqe ssss', ...MIXED()),
  stage('15/8', 96, 'ceee cq ssss', ...MIXED()),
  stage('17/16', 84, 'x3 xd x2 x1', w('q ee xd x1', 'xd x1'), w('q ee ssss x3 x2 x1', 'x3')),
].map((s, i) => ({ ...s, hull: 100 + i * 2, hit: 20 + Math.floor(i / 4) }));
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
export function loadRhythm(number, weapon, previous) {
  const { figures, need } = STAGES[number - 1][weapon];
  const { meters } = STAGES[number - 1];
  for (let tries = 0; ; tries++) {
    const meter = pick(meters);
    const bar = fillBar(figures, meter);
    if (!bar) continue;
    if (tries < 500) {
      if (isRest(bar[0]) || bar.some((id, i) => isRest(id) && bar[i + 1] && isRest(bar[i + 1]))) continue;
      // Keep bars readable and sayable on a small phone.
      const ticks = bar.reduce((n, id) => n + CELLS[id].len, 0);
      if (syllableCount(bar) > Math.max(12, ticks / 4.5) && number !== 10 && number !== 11) continue;
      if (number >= 10 && number <= 11 && syllableCount(bar) > 14) continue;
      if (!bar.some((id) => need.includes(id))) continue;
      if (bar.join() === previous?.join()) continue;
    }
    return { bar, meter };
  }
}

// results: one 'good' | 'early' | 'late' | 'missed' per syllable.
export function fire(fight, weapon, results, extra = 0, power = 1) {
  const f = { ...fight };
  const max = full(f.stage);
  const n = results.length;
  // Every extra sound cancels one and a half hits, so filling the bar with
  // fast syllables does no damage.
  const landed = results.reduce((t, s) => t + (s === 'good' ? 1 : s === 'missed' ? 0 : 0.5), 0);
  const kept = landed ? Math.max(0, landed - extra * 1.5) / landed : 0;
  const shots = results.map((status) => {
    const strength = status === 'good' ? 1 : status === 'missed' ? 0 : 0.5;
    f.heat = Math.max(0, Math.min(max.heat, f.heat + (status === 'missed' ? 90 : status === 'good' ? -30 : 20) / n));
    const onShield = f.shield > 0;
    const damage = Math.ceil(((onShield ? WEAPONS[weapon].shield : WEAPONS[weapon].hull) * strength * power * kept) / n);
    if (onShield) f.shield = Math.max(0, f.shield - damage);
    else f.hull = Math.max(0, f.hull - damage);
    f.hit += strength * kept;
    f.notes += 1;
    return { status, damage, onShield, shield: f.shield, hull: f.hull };
  });
  f.heat = Math.round(Math.min(max.heat, f.heat + (extra * 90) / n));
  f.turns += 1;
  const accuracy = Math.max(0, shots.reduce((t, s) => t + (s.status === 'good' ? 1 : s.status === 'missed' ? 0 : 0.5), 0) - extra * 1.5) / n;
  // Halfway down, the rival raises its shield again, once.
  f.raised = !f.shieldBack && f.hull > 0 && f.hull <= max.hull / 2;
  if (f.raised) { f.shield = 35; f.shieldBack = true; }
  f.overheated = f.heat >= max.heat;
  // Accurate rhythm also steers the ship out of the way.
  const hit = STAGES[f.stage - 1].hit;
  f.incoming = f.hull <= 0 ? 0 : f.overheated ? hit + 8 : Math.round(hit * (1 - accuracy * 0.75));
  f.ship = Math.max(0, f.ship - f.incoming);
  if (f.overheated) f.heat = 35; // the boiler vents, at the price of a full hit
  return { fight: f, shots, accuracy, kept };
}

export const outcome = (f) => (f.hull <= 0 ? 'won' : f.ship <= 0 ? 'lost' : null);
export const starsFor = (f) => { const a = f.notes ? f.hit / f.notes : 0; return a >= 0.9 ? 3 : a >= 0.7 ? 2 : 1; };
