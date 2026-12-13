// Draws one figure as sheet music. Notes sit where they fall in time.
import { CELLS, slots } from './rhythm.js';

const oval = (x, open) => open
  ? `<ellipse cx="${x}" cy="55" rx="6.6" ry="4.7" transform="rotate(-22 ${x} 55)" fill="none" stroke="currentColor" stroke-width="2.8"/>`
  : `<ellipse cx="${x}" cy="55" rx="7" ry="5.2" transform="rotate(-22 ${x} 55)"/>`;
const stem = (x) => `<rect x="${x + 4.4}" y="14" width="2.4" height="40"/>`;
const dot = (x) => `<circle cx="${x + 13}" cy="53" r="2.6"/>`;
const flag = (x, n) => Array.from({ length: n }, (_, i) =>
  `<path d="M${x + 6} ${14 + i * 10} q2 8 8 12 q7 6 3 15 q1 -10 -11 -15 z"/>`).join('');
const beam = (a, b, y) => `<rect x="${a + 4.4}" y="${y}" width="${b - a + 2.4}" height="5.5"/>`;

function rest(x, len) {
  if (len >= 12) {
    const q = `<path transform="translate(${x - 50} 2)" d="M43 13 L57 30 Q48 39 58 50 Q44 47 46 55 Q47 60 53 64 Q36 60 38 50 Q39 43 49 43 L39 31 Q52 22 43 13 Z"/>`;
    return q + (len === 18 ? `<circle cx="${x + 14}" cy="38" r="2.6"/>` : '');
  }
  const hook = (dy) => `<circle cx="${x - 5}" cy="${30 + dy}" r="3.6"/><path d="M${x - 5} ${33 + dy} q6 4 13 -5" fill="none" stroke="currentColor" stroke-width="2.4"/>`;
  return `<path d="M${x + 8} 27 L${x - 1} 60" stroke="currentColor" stroke-width="2.6"/>` + hook(0) + (len < 6 ? hook(10) : '') + (len < 3 ? hook(-10) : '');
}

export function svg(id) {
  const cell = CELLS[id];
  // Crowded figures get extra room so the note heads do not collide.
  const width = Math.max((cell.len / 12) * 100, slots(id).length * 18);
  const notes = [];
  let at = 0;
  for (const p of cell.parts) {
    const len = Math.abs(p);
    // Centre each note over its syllable.
    notes.push({ x: 0, at, len, rest: p < 0 });
    at += len;
  }
  const places = slots(id);
  notes.forEach((n) => {
    const i = places.findIndex((s) => s.at === n.at);
    n.x = ((i + 0.5) / places.length) * width;
  });

  let out = '';
  for (const n of notes) {
    if (n.rest) { out += rest(n.x, n.len); continue; }
    const x = n.x - 2;
    out += oval(x, n.len >= 24);
    if (n.len < 48) out += stem(x);
    if ([9, 18, 36].includes(n.len)) out += dot(x);
  }
  // Join neighbouring short notes with beams; a note on its own gets flags.
  const short = (n) => n && !n.rest && n.len < 12;
  const two = (n) => short(n) && n.len <= 3;
  const three = (n) => short(n) && n.len < 3;
  for (let i = 0; i < notes.length; i++) {
    if (!short(notes[i])) continue;
    let j = i;
    // Tied figures are beamed beat by beat.
    while (short(notes[j + 1]) && !(cell.ties.length && notes[j + 1].at % 12 === 0)) j++;
    if (i === j) out += flag(notes[i].x - 2, notes[i].len < 3 ? 3 : notes[i].len === 3 ? 2 : 1);
    else {
      out += beam(notes[i].x - 2, notes[j].x - 2, 14);
      for (let k = i; k <= j; k++) {
        if (!two(notes[k])) continue;
        if (two(notes[k + 1])) out += beam(notes[k].x - 2, notes[k + 1].x - 2, 22.5);
        else if (!two(notes[k - 1])) {
          const x = notes[k].x - 2;
          out += k === i ? beam(x, x + 9, 22.5) : beam(x - 9, x, 22.5);
        }
      }
    }
    if (i !== j) for (let k = i; k <= j; k++) {
      if (!three(notes[k])) continue;
      const x = notes[k].x - 2;
      if (three(notes[k + 1]) && k < j) out += beam(x, notes[k + 1].x - 2, 31);
      else if (!three(notes[k - 1]) || k === i) out += k === i ? beam(x, x + 8, 31) : beam(x - 8, x, 31);
    }
    i = j;
  }
  for (const i of cell.ties) {
    const a = notes[i - 1].x, b = notes[i].x - 4;
    out += `<path d="M${a} 61 Q${(a + b) / 2} 70 ${b} 61" fill="none" stroke="currentColor" stroke-width="2.6"/>`;
  }
  if (id === 'tri') out += `<text x="${notes[1].x + 3}" y="11" text-anchor="middle" font-size="15" font-weight="800" font-family="Rubik, sans-serif">3</text>`;
  // A single long note keeps full size, above its first syllable.
  if (notes.length === 1 && places.length > 1) {
    return `<svg viewBox="${notes[0].x - 22} 0 44 66" style="width:${100 / places.length}%" overflow="visible" aria-hidden="true">${out}</svg>`;
  }
  return `<svg viewBox="0 0 ${width} 66" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${out}</svg>`;
}
