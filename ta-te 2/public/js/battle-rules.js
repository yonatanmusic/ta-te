// The numbers of the battles. Change them here to make them easier or harder.
import { CELLS, METERS, barTicks, fillBar, syllableCount } from './rhythm.js';

// 30-level campaign: true beginners → academy dictation.
// Each planet has three guards: learn (slow/short), mix (medium + breathers), master (fast/longer).
const w = (figures, need) => ({ figures: figures.split(' '), need: need.split(' ') });

export const STAGES = [
  // Galaxy 1: First sips
  { meters: ['2/4','4/4'], bpm: {learn:50, mix:64, master:80}, fresh: ['q','h'], bars: {learn:1, mix:1, master:2}, figures: 'q h', need: 'q h' },
  { meters: ['2/4','4/4'], bpm: {learn:50, mix:64, master:80}, fresh: ['w'], bars: {learn:1, mix:1, master:2}, figures: 'q h w', need: 'w q' },
  { meters: ['2/4','4/4'], bpm: {learn:54, mix:68, master:84}, fresh: ['ee'], bars: {learn:1, mix:2, master:2}, figures: 'q h ee', need: 'ee' },
  { meters: ['2/4','3/4','4/4'], bpm: {learn:56, mix:70, master:88}, fresh: ['qr'], bars: {learn:1, mix:2, master:2}, figures: 'q h qr ee', need: 'qr' },
  { meters: ['3/4'], bpm: {learn:58, mix:72, master:90}, fresh: ['dh'], bars: {learn:1, mix:2, master:3}, figures: 'q h dh ee', need: 'dh ee' },
  { meters: ['2/4','3/4','4/4'], bpm: {learn:60, mix:74, master:92}, fresh: ['qr','h','w','dh'], bars: {learn:2, mix:2, master:3}, figures: 'q h qr dh w ee', need: 'h w qr' },
  // Galaxy 2: Splitting the beat
  { meters: ['2/4','4/4'], bpm: {learn:58, mix:72, master:90}, fresh: ['ssss'], bars: {learn:1, mix:2, master:2}, figures: 'q ee ssss', need: 'ssss' },
  { meters: ['2/4','4/4'], bpm: {learn:60, mix:74, master:92}, fresh: ['ess','sse'], bars: {learn:1, mix:2, master:3}, figures: 'q ee ess sse ssss', need: 'ess sse ssss' },
  { meters: ['2/4','4/4'], bpm: {learn:62, mix:76, master:94}, fresh: ['re'], bars: {learn:1, mix:2, master:2}, figures: 'q ee re', need: 're' },
  { meters: ['2/4','3/4','4/4'], bpm: {learn:64, mix:78, master:96}, fresh: ['dqe','edq'], bars: {learn:1, mix:2, master:3}, figures: 'q h dqe edq ee', need: 'dqe edq' },
  { meters: ['2/4','4/4'], bpm: {learn:66, mix:80, master:98}, fresh: ['des','sde'], bars: {learn:1, mix:2, master:3}, figures: 'q ee des sde', need: 'des sde' },
  { meters: ['2/4','3/4','4/4'], bpm: {learn:68, mix:82, master:100}, fresh: ['syn'], bars: {learn:1, mix:2, master:3}, figures: 'q h syn ee', need: 'syn' },
  // Galaxy 3: Flow and swing
  { meters: ['2/4','4/4'], bpm: {learn:64, mix:78, master:96}, fresh: ['ress','rsss'], bars: {learn:1, mix:2, master:3}, figures: 'q ee ress rsss', need: 'ress rsss' },
  { meters: ['2/4','3/4','4/4'], bpm: {learn:66, mix:80, master:98}, fresh: ['tri'], bars: {learn:1, mix:2, master:3}, figures: 'q ee tri', need: 'tri' },
  { meters: ['2/4','4/4'], bpm: {learn:68, mix:82, master:100}, fresh: ['tiq','tie'], bars: {learn:1, mix:2, master:3}, figures: 'q ee tiq tie', need: 'tiq tie' },
  { meters: ['6/8'], bpm: {learn:60, mix:72, master:88}, fresh: ['cq','ceee','cqe'], bars: {learn:1, mix:2, master:2}, figures: 'cq cqe ch ceee', need: 'cqe ceee' },
  { meters: ['6/8'], bpm: {learn:62, mix:76, master:90}, fresh: ['cr','ceq'], bars: {learn:1, mix:2, master:3}, figures: 'cq cqe cr ceq ceee', need: 'cr ceee' },
  { meters: ['9/8','12/8'], bpm: {learn:64, mix:78, master:92}, fresh: ['cdot','cree'], bars: {learn:1, mix:2, master:3}, figures: 'cq cqe cdot ceee cree', need: 'cdot cree' },
  // Galaxy 4: Strange worlds
  { meters: ['5/4'], bpm: {learn:70, mix:84, master:100}, fresh: ['q','h','dh'], bars: {learn:1, mix:2, master:3}, figures: 'q h dh ee', need: 'h ee' },
  { meters: ['5/8'], bpm: {learn:72, mix:86, master:102}, fresh: ['cq','ceee'], bars: {learn:1, mix:2, master:3}, figures: 'q cq ceee cqe', need: 'cq ceee' },
  { meters: ['7/8'], bpm: {learn:74, mix:88, master:104}, fresh: ['cqe','ee'], bars: {learn:1, mix:2, master:3}, figures: 'q cqe ceee ee ssss', need: 'cqe ee' },
  { meters: ['11/8','13/8'], bpm: {learn:76, mix:90, master:106}, fresh: ['ceee','cq'], bars: {learn:2, mix:3, master:4}, figures: 'ceee cq q ee', need: 'ceee ee' },
  { meters: ['15/8'], bpm: {learn:78, mix:92, master:108}, fresh: ['ssss','n8'], bars: {learn:2, mix:3, master:4}, figures: 'ceee ssss n8', need: 'ssss n8' },
  { meters: ['17/16'], bpm: {learn:70, mix:84, master:100}, fresh: ['x3','xd','x2'], bars: {learn:1, mix:2, master:3}, figures: 'q ee x3 xd x2 ssss', need: 'x3 x2' },
  // Galaxy 5: The Academy (dictation-style)
  { meters: ['2/4','3/4','4/4'], bpm: {learn:72, mix:88, master:108}, fresh: ['q','ee','qr','h'], bars: {learn:2, mix:3, master:4}, figures: 'q h ee qr', need: 'qr ee' },
  { meters: ['2/4','4/4'], bpm: {learn:76, mix:92, master:112}, fresh: ['ssss','re','ess'], bars: {learn:2, mix:3, master:4}, figures: 'ssss re ess', need: 're ssss' },
  { meters: ['2/4','3/4','4/4'], bpm: {learn:80, mix:96, master:116}, fresh: ['syn','dqe','tri'], bars: {learn:2, mix:3, master:4}, figures: 'syn dqe tri', need: 'syn tri' },
  { meters: ['6/8','9/8'], bpm: {learn:70, mix:84, master:100}, fresh: ['cq','ceee','cdot'], bars: {learn:2, mix:3, master:4}, figures: 'cq ceee cdot', need: 'cdot ceee' },
  { meters: ['5/8','7/8','11/8'], bpm: {learn:74, mix:90, master:108}, fresh: ['ceee','cqe','ssss'], bars: {learn:2, mix:3, master:4}, figures: 'ceee cqe ssss', need: 'ceee ssss' },
  { meters: ['4/4','6/8','7/8'], bpm: {learn:80, mix:96, master:120}, fresh: ['syn','tri','ssss','ceee'], bars: {learn:3, mix:4, master:4}, figures: 'syn tri ssss ceee', need: 'syn ceee' },
];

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

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const isRest = (id) => CELLS[id].parts.every((p) => p < 0);

function canFillGroup(lengths, target) {
  const reachable = new Set([0]);
  for (let at = 0; at < target; at++) {
    if (!reachable.has(at)) continue;
    for (const len of lengths) if (at + len <= target) reachable.add(at + len);
  }
  return reachable.has(target);
}

// One unified musical challenge per guardian. Difficulty changes tempo and phrase length,
// never the kind of equipment a player chooses.
export function loadRhythm(number, guard = 'mix', previous) {
  const stage = STAGES[number - 1];
  const figures = stage.figures.split(' ');
  const need = stage.need.split(' ');
  const lengths = [...new Set(figures.map((id) => CELLS[id].len))];
  const meters = stage.meters.filter((name) => METERS[name].groups.every((group) => canFillGroup(lengths, group)));
  if (!meters.length) throw new Error(`No playable meter for stage ${number}`);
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

export function scoreGuardian(previous, results, extra = 0) {
  const good = results.filter((item) => item.status === 'good').length;
  const partial = results.filter((item) => item.status === 'early' || item.status === 'late').length;
  const missed = results.filter((item) => item.status === 'missed').length;
  const total = Math.max(1, results.length);
  const accuracy = Math.max(0, (good + partial * 0.5) / total - Math.min(0.3, extra * 0.06));
  const warmthChange = good * 1.2 - missed * 15 - partial * 6 - extra * 8
    + (accuracy >= 0.92 ? 5 : 0) - (accuracy < 0.65 ? 8 : 0);
  return {
    warmth: Math.max(0, Math.min(100, previous.warmth + warmthChange)),
    blessing: Math.max(0, Math.min(100, previous.blessing + Math.round(accuracy * 18))),
    turns: previous.turns + 1,
    accuracySum: previous.accuracySum + accuracy,
    accuracy,
    mistakes: missed + partial + extra,
  };
}

export const starsFor = (progress) => {
  const average = progress.turns ? progress.accuracySum / progress.turns : 0;
  return average >= 0.92 ? 3 : average >= 0.78 ? 2 : 1;
};
