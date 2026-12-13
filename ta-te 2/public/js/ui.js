import { t, lang } from './i18n.js';
import { CELLS, WORDS, slots, split, barTicks, palette } from './rhythm.js';
import { svg } from './notation.js';

// Small DOM builder. Text is always inserted as text, never as HTML.
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}

export const button = (label, onclick, kind = '', extra = {}) =>
  h('button', { type: 'button', class: `btn ${kind}`, onclick, ...extra }, label);

export function cellBlock(id, words = true) {
  const art = document.createElement('div');
  art.innerHTML = svg(id);
  const under = slots(id);
  return h('div', { class: `cell c-${CELLS[id].color} len-${CELLS[id].len}`, style: `flex-grow:${CELLS[id].len}` },
    art.firstChild,
    h('div', { class: `syllables${under.length > 3 ? ' tight' : ''}`, lang },
      under.map((s) => h('span', { class: `${s.key === 'rest' ? 'silent' : ''}${words || s.key === 'rest' ? '' : ' hidden'}` }, WORDS[lang][s.key]))));
}

export const cellName = (id) => slots(id).map((s) => WORDS[lang][s.key]).filter(Boolean).join('-');

const meterSign = (meter) => h('div', { class: 'meter', 'aria-label': meter }, meter.split('/').map((n) => h('span', {}, n)));

// Bars of rhythm. Music always reads left to right, also in Hebrew.
// `open` leaves room for the figures a student has not placed yet.
export function strip(pattern, { meter = '4/4', words = true, small = false, open = 0 } = {}) {
  const cells = pattern.map((id) => cellBlock(id, words));
  let next = 0;
  const bars = split(pattern, meter);
  while (bars.length < open) bars.push([]);
  const rows = bars.map((bar, i) => {
    const used = bar.reduce((n, id) => n + CELLS[id].len, 0);
    const room = open ? barTicks(meter) - used : 0;
    return h('div', { class: 'bar' }, meterSign(meter),
      bar.map(() => cells[next++]),
      room > 0 ? h('div', { class: 'cell empty', style: `flex-grow:${room}` }) : null);
  });
  const dot = h('div', { class: 'dot' });
  const el = h('div', { class: `strip${small ? ' small' : ''}`, dir: 'ltr', role: 'img',
    'aria-label': `${meter}: ${pattern.map(cellName).join(', ')}` }, rows, small ? null : dot);
  const spanOf = (n) => cells[n.cell].querySelectorAll('.syllables span')[n.slot];
  el.light = (note) => {
    el.querySelectorAll('.lit').forEach((s) => s.classList.remove('lit'));
    if (!note) { dot.classList.remove('on'); return; }
    const span = spanOf(note);
    span.classList.add('lit');
    const a = el.getBoundingClientRect();
    const b = span.getBoundingClientRect();
    const top = cells[note.cell].getBoundingClientRect().top - a.top;
    dot.style.transform = `translate(${b.left - a.left + b.width / 2}px, ${top}px)`;
    dot.classList.add('on');
    dot.firstChild?.remove();
    dot.append(h('i'));
  };
  // Held beats are not new sounds, so they are not marked.
  el.mark = (notes, results) => notes.filter((n) => n.sound).forEach((n, i) => {
    const span = spanOf(n);
    span.className = `mark ${results[i].status}`;
    span.title = t(results[i].status);
  });
  return el;
}

export function choices(label, options, value, onchange) {
  return h('fieldset', { class: 'choices' }, h('legend', {}, label),
    options.map(([v, text]) => button(text, () => onchange(v), 'chip', { 'aria-pressed': String(v === value) })));
}

// The figures that first appear at a level.
export function newFigures(level, meter) {
  return h('div', { class: 'figures', dir: 'ltr' },
    palette(level, meter).filter((id) => CELLS[id].level === level).map((id) => h('div', { class: 'brick' }, cellBlock(id))));
}
