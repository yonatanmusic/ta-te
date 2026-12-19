import { t, lang } from './i18n.js?v=22';
import { CELLS, WORDS, METERS, slots, split, barTicks, palette } from './rhythm.js';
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

// Short-lived, in-app error toasts. Kept separate from browser push notifications.
export function notifyError(message) {
  const text = String(message || '').trim();
  if (!text) return;
  let host = document.querySelector('.toast-stack');
  if (!host) {
    host = document.createElement('div');
    host.className = 'toast-stack';
    host.setAttribute('aria-live', 'assertive');
    host.setAttribute('aria-relevant', 'additions');
    document.body.append(host);
  }
  const toast = document.createElement('div');
  toast.className = 'error-toast';
  toast.setAttribute('role', 'alert');
  toast.textContent = text;
  host.append(toast);
  while (host.children.length > 3) host.firstElementChild.remove();
  requestAnimationFrame(() => toast.classList.add('is-visible'));
  setTimeout(() => {
    toast.classList.remove('is-visible');
    setTimeout(() => toast.remove(), 180);
  }, 3000);
}

export const button = (label, onclick, kind = '', extra = {}) =>
  h('button', { type: 'button', class: `btn ${kind}`, onclick, ...extra }, label);

export function cellBlock(id, words = true) {
  const art = document.createElement('div');
  art.innerHTML = svg(id);
  const under = slots(id);
  return h('div', { class: `cell c-${CELLS[id].color} len-${CELLS[id].len} n-${under.length}${under.length > 5 ? ' dense' : ''}`, style: `flex-grow:${CELLS[id].len}` },
    art.firstChild,
    h('div', { class: `syllables${under.length > 5 ? ' tiny' : under.length > 3 ? ' tight' : ''}`, lang },
      under.map((s) => h('span', { class: `${s.key === 'rest' ? 'silent' : ''}${s.key === 'hold' ? ' hold' : ''}${words || s.key === 'rest' ? '' : ' hidden'}` }, s.key === 'hold' ? `-${WORDS[lang].hold}` : WORDS[lang][s.key]))));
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
  const rows = bars.flatMap((bar) => {
    // Long bars break onto a second line between figures, so they stay readable.
    const lines = [[]];
    let width = 0, used = 0;
    // Split a long bar into lines of similar length.
    const total = bar.reduce((n, id) => n + CELLS[id].len, 0);
    const limit = total > 48 ? total / Math.ceil(total / 48) + 6 : 48;
    for (const id of bar) {
      if (width && width + CELLS[id].len > limit) { lines.push([]); width = 0; }
      lines.at(-1).push(cells[next++]);
      width += CELLS[id].len;
      used += CELLS[id].len;
    }
    const room = open ? barTicks(meter) - used : 0;
    return lines.map((line, j) => h('div', { class: 'bar' },
      j === 0 ? meterSign(meter) : h('div', { class: 'meter' }),
      line,
      room > 0 && j === lines.length - 1 ? h('div', { class: 'cell empty', style: `flex-grow:${Math.min(room, 48)}` }) : null));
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

export function meterSelect(value, onchange) {
  const select = h('select', { dir: 'ltr', onchange: (e) => onchange(e.target.value) },
    Object.keys(METERS).map((m) => h('option', { value: m, selected: m === value }, m)));
  return h('label', { class: 'pick' }, t('meter'), select);
}
