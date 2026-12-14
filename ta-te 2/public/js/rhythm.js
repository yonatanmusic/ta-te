// Rhythm data. Used by the app and by the Cloudflare server.
// Time is counted in ticks: a quarter note is 12, so halves, quarters of a beat
// and thirds of a beat are all whole numbers.

// Each figure is a list of notes: a number is a note of that length, a negative
// number is a rest. `level` is where the figure first appears.
const fig = (level, color, parts, ties = []) => ({ level, color, parts, ties, len: parts.reduce((n, p) => n + Math.abs(p), 0) });

export const CELLS = {
  // Simple time (the beat is a quarter note)
  q: fig(1, 'long', [12]),                 // ta
  ee: fig(1, 'eighth', [6, 6]),            // ta-te
  qr: fig(2, 'rest', [-12]),               // _
  h: fig(2, 'long', [24]),                 // ta-a
  dh: fig(3, 'long', [36]),                // ta-a-a
  w: fig(3, 'long', [48]),                 // ta-a-a-a
  ssss: fig(4, 'sixteen', [3, 3, 3, 3]),   // ta-fa-te-fe
  ess: fig(4, 'sixteen', [6, 3, 3]),       // ta-te-fe
  sse: fig(4, 'sixteen', [3, 3, 6]),       // ta-fa-te
  re: fig(5, 'eighth', [-6, 6]),           // _-te
  ress: fig(5, 'sixteen', [-6, 3, 3]),     // _-te-fe
  rsss: fig(5, 'sixteen', [-3, 3, 3, 3]),  // _-fa-te-fe
  dqe: fig(6, 'dotted', [18, 6]),          // ta-a-te
  edq: fig(6, 'dotted', [6, 18]),          // ta-te-e (eighth + dotted quarter)
  des: fig(6, 'dotted', [9, 3]),           // ta-fe
  sde: fig(6, 'dotted', [3, 9]),           // ta-fa
  syn: fig(6, 'dotted', [6, 12, 6]),       // sin-ko-pa
  tri: fig(7, 'triplet', [4, 4, 4]),       // ta-te-ti
  tiq: fig(7, 'dotted', [12, 6, 6], [1]),     // ta-a-te (quarter tied to an eighth)
  tie: fig(7, 'dotted', [6, 6, 6, 6], [2]),   // ta-te-a-te (tied across the beat)
  // Three-and two-16th groups, used in 17/16
  x3: fig(4, 'sixteen', [3, 3, 3]),        // ta-fa-te
  xd: fig(4, 'dotted', [9]),               // ta
  x2: fig(4, 'sixteen', [3, 3]),           // ta-fa
  x1: fig(4, 'eighth', [6]),               // ta
  // 32nd notes: ta-na-fa-na-te-na-fe-na
  n8: fig(8, 'thirty', [1.5, 1.5, 1.5, 1.5, 1.5, 1.5, 1.5, 1.5]),
  nm: fig(8, 'thirty', [3, 1.5, 1.5, 3, 1.5, 1.5]),   // ta-fa-na-te-fe-na
  nf: fig(8, 'thirty', [1.5, 1.5, 3, 1.5, 1.5, 3]),   // ta-na-fa-te-na-fe
  na: fig(8, 'thirty', [6, 1.5, 1.5, 1.5, 1.5]),      // ta-te-na-fe-na
  nb: fig(8, 'thirty', [1.5, 1.5, 1.5, 1.5, 6]),      // ta-na-fa-na-te
  r1: fig(8, 'thirty', [-1.5, 1.5, 1.5, 1.5, 1.5, 1.5, 1.5, 1.5]),
  r2: fig(8, 'thirty', [-3, 1.5, 1.5, 3, 1.5, 1.5]),  // _-fa-na-te-fe-na
  r3: fig(8, 'thirty', [3, -1.5, 1.5, 3, -1.5, 1.5]), // ta-_-na-te-_-na
  // Compound time (the beat is a dotted quarter), also the "3" groups in 5/8 and 7/8
  cq: fig(1, 'long', [18]),                // ta
  ceee: fig(1, 'triplet', [6, 6, 6]),      // ta-te-ti
  cqe: fig(2, 'eighth', [12, 6]),          // ta-ti
  cr: fig(2, 'rest', [-18]),               // _
  ch: fig(3, 'long', [36]),                // ta-a
  ceq: fig(4, 'eighth', [6, 12]),          // ta-te
  cree: fig(5, 'triplet', [-6, 6, 6]),     // _-te-ti
  crre: fig(5, 'eighth', [-12, 6]),        // _-ti
  cdot: fig(6, 'dotted', [9, 3, 6]),       // ta-fa-ti
};
const SIMPLE = ['q', 'ee', 'qr', 'h', 'dh', 'w', 'ssss', 'ess', 'sse', 're', 'ress', 'rsss', 'dqe', 'edq', 'des', 'sde', 'syn', 'tri', 'tiq', 'tie', 'x3', 'xd', 'x2', 'x1', 'n8', 'nm', 'nf', 'na', 'nb', 'r1', 'r2', 'r3'];
const COMPOUND = ['cq', 'ceee', 'cqe', 'cr', 'ch', 'ceq', 'cree', 'crre', 'cdot'];

// groups: the length of each beat in a bar, in ticks.
const meter = (pool, ...groups) => ({ pool, groups });
export const METERS = {
  '2/4': meter('simple', 12, 12),
  '3/4': meter('simple', 12, 12, 12),
  '4/4': meter('simple', 12, 12, 12, 12),
  '6/8': meter('compound', 18, 18),
  '9/8': meter('compound', 18, 18, 18),
  '12/8': meter('compound', 18, 18, 18, 18),
  '5/4': meter('simple', 12, 12, 12, 12, 12),
  '5/8': meter('mixed', 12, 18),
  '7/8': meter('mixed', 12, 12, 18),
  '11/8': meter('mixed', 18, 18, 18, 12),
  '13/8': meter('mixed', 18, 18, 18, 12, 12),
  '15/8': meter('mixed', 18, 18, 18, 12, 12, 12),
  '17/16': meter('mixed', 12, 12, 12, 9, 6),
};
export const barTicks = (name) => METERS[name].groups.reduce((a, b) => a + b, 0);
export const LEVELS = [1, 2, 3, 4, 5, 6, 7, 8];
export const BARS = [1, 2, 4];

// The lengths a figure may have if it starts on beat number `beat` of the bar.
function spans(name, beat) {
  const out = [];
  let sum = 0;
  for (const g of METERS[name].groups.slice(beat)) out.push(sum += g);
  return out;
}
const beatAt = (name, at) => {
  let sum = 0;
  return METERS[name].groups.findIndex((g) => { const hit = sum === at; sum += g; return hit; });
};
// Figures that may go at this point of a bar (at = ticks already filled).
export function choicesAt(ids, name, at) {
  const beat = beatAt(name, at);
  return beat < 0 ? [] : ids.filter((id) => spans(name, beat).includes(CELLS[id].len));
}

// Every figure a student can meet at this level in this time signature.
export function palette(level, name) {
  const { pool, groups } = METERS[name];
  const ids = pool === 'simple' ? SIMPLE : pool === 'compound' ? COMPOUND : [...SIMPLE, ...COMPOUND];
  // The "x" groups are needed at every level, or 17/16 could not be filled.
  return ids.filter((id) => (CELLS[id].level <= level || id.startsWith('x')) && groups.some((_, i) => spans(name, i).includes(CELLS[id].len)));
}

// One bar made only of these figures, always landing on the beats.
export function fillBar(ids, name) {
  const out = [];
  let at = 0;
  while (at < barTicks(name)) {
    const fits = choicesAt(ids, name, at);
    if (!fits.length) return null;
    // Long notes are drawn less often so bars stay interesting.
    let id = pick(fits);
    if (CELLS[id].len >= 24 && Math.random() < 0.5) id = pick(fits);
    out.push(id);
    at += CELLS[id].len;
  }
  return out;
}

export const syllableCount = (pattern) => pattern.reduce((n, id) => n + slots(id).filter((s) => s.sound).length, 0);

// The words students say, by where the note falls inside the beat.
// Change them here if you teach other syllables.
export const WORDS = {
  en: { 0: 'ta', 3: 'fa', 6: 'te', 9: 'fe', 4: 'te', 8: 'ti', 12: 'ti', hold: 'a', rest: '_', na: 'na', sin: 'sin', ko: 'ko', pa: 'pa', tied: '' },
  he: { 0: 'תָאָ', 3: 'פָאָ', 6: 'תֶה', 9: 'פֶה', 4: 'תֶה', 8: 'תִי', 12: 'תִי', hold: 'אָ', rest: '_', na: 'נָאָ', sin: 'סִנְ', ko: 'קוֹ', pa: 'פָּה', tied: '' },
};

// What appears under a figure: one entry per syllable, held beat or rest.
export function slots(id) {
  const c = CELLS[id];
  const compound = id.startsWith('c');
  const beat = compound ? 18 : 12;
  const out = [];
  let at = 0;
  for (const [i, p] of c.parts.entries()) {
    const len = Math.abs(p);
    if (c.ties.includes(i)) {
      out.findLast((s) => s.sound).sound += len;
      out.push({ at, key: 'hold', sound: 0 });
      at += len;
      continue;
    }
    let key = at % beat;
    if (compound) key = { 0: 0, 6: 6, 9: 3, 12: 12 }[key];
    else if (key % 3 === 1.5) key = 'na';
    out.push({ at, key: p < 0 ? 'rest' : key, sound: p > 0 ? len : 0 });
    if (p > 0) {
      for (let b = (Math.floor(at / beat) + 1) * beat; b < at + len; b += beat) out.push({ at: b, key: 'hold', sound: 0 });
    }
    at += len;
  }
  // Eighth, quarter, eighth has its own word: sin-ko-pa.
  if (id === 'syn') ['sin', 'ko', 'tied', 'pa'].forEach((key, i) => { out[i].key = key; });
  if (id === 'edq') ['te', 'hold', 'hold'].forEach((key, i) => { if (out[i]) out[i].key = key; });
  return out;
}

export function split(pattern, meter) {
  const bars = [[]];
  let used = 0;
  for (const id of pattern) {
    if (used >= barTicks(meter)) { bars.push([]); used = 0; }
    bars.at(-1).push(id);
    used += CELLS[id].len;
  }
  return bars;
}

// Every syllable's place, in ticks from the start.
export function noteList(pattern) {
  const notes = [];
  let at = 0;
  pattern.forEach((id, cell) => {
    slots(id).forEach((s, slot) => { if (s.key !== 'rest') notes.push({ cell, slot, at: at + s.at, sound: s.sound }); });
    at += CELLS[id].len;
  });
  return notes;
}

const pick = (list) => list[Math.floor(Math.random() * list.length)];
export const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const isRest = (id) => CELLS[id].parts.every((p) => p < 0);

export function generate({ level, meter, bars = 1 }, previous) {
  // The newest figures that fit this time signature, so each level really practises them.
  const all = palette(level, meter);
  const top = Math.max(...all.map((id) => CELLS[id].level));
  const fresh = all.filter((id) => CELLS[id].level === top);
  for (let tries = 0; ; tries++) {
    const p = Array.from({ length: bars }, () => fillBar(all, meter)).flat();
    if (tries < 200) {
      if (isRest(p[0])) continue;
      if (p.some((id, i) => isRest(id) && p[i + 1] && isRest(p[i + 1]))) continue;
      if (level > 1 && !p.some((id) => fresh.includes(id))) continue;
      if (previous && same(p, previous)) continue;
    }
    return p;
  }
}

// Three choices: the answer plus two that differ from it by one figure.
export function makeOptions(answer, settings) {
  const all = palette(settings.level, settings.meter);
  const options = [answer];
  for (let tries = 0; options.length < 3 && tries < 300; tries++) {
    let p = [...answer];
    const i = Math.floor(Math.random() * p.length);
    const others = all.filter((id) => id !== p[i] && CELLS[id].len === CELLS[p[i]].len);
    if (others.length && tries < 150) p[i] = pick(others);
    else p = generate(settings, answer);
    if (!options.some((o) => same(o, p))) options.push(p);
  }
  return options.sort(() => Math.random() - 0.5);
}
