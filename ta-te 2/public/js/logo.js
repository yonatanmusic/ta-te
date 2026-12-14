// A glass of tea whose steam is made of notes.
const note = (x, y, cls) => `<g class="note ${cls}"><ellipse cx="${x}" cy="${y}" rx="6.5" ry="5" transform="rotate(-22 ${x} ${y})"/><rect x="${x + 4}" y="${y - 25}" width="2.6" height="25"/><path d="M${x + 6} ${y - 25} q2 6 7 9 q6 5 2 12 q1 -8 -9 -12z"/></g>`;
const pair = (x, y, cls) => `<g class="note ${cls}">${[x, x + 18].map((a) => `<ellipse cx="${a}" cy="${y}" rx="6" ry="4.6" transform="rotate(-22 ${a} ${y})"/><rect x="${a + 3.6}" y="${y - 23}" width="2.6" height="23"/>`).join('')}<path d="M${x + 3.6} ${y - 23} l20.6 -3 v6 l-20.6 3z"/></g>`;

export const LOGO = `<svg class="teacup" viewBox="0 0 160 160" aria-hidden="true">
  <g fill="none" stroke="var(--soft)" stroke-width="3" stroke-linecap="round" opacity=".55">
    <path d="M58 76 c-10 -10 10 -16 0 -28"/><path d="M82 76 c-10 -10 8 -18 0 -30"/><path d="M104 76 c-9 -10 9 -15 2 -26"/>
  </g>
  <g fill="var(--ink)">${note(44, 48, 'a')}${pair(68, 34, 'b')}${note(120, 48, 'c')}</g>
  <path d="M118 92 h10 a18 18 0 0 1 0 36 h-14" fill="none" stroke="var(--tomato)" stroke-width="9"/>
  <path d="M34 82 h92 l-6 42 q-3 20 -24 20 h-32 q-21 0 -24 -20z" fill="var(--tomato)"/>
  <ellipse cx="80" cy="82" rx="46" ry="7" fill="var(--lemon)"/>
  <circle cx="63" cy="92" r="6" fill="#bdfff0" stroke="var(--ink)" stroke-width="2.5"/>
  <circle cx="97" cy="92" r="6" fill="#bdfff0" stroke="var(--ink)" stroke-width="2.5"/>
  <circle cx="64.5" cy="91" r="2.2" fill="var(--ink)"/>
  <circle cx="98.5" cy="91" r="2.2" fill="var(--ink)"/>
  <path d="M69 106 q11 7 22 0" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-linecap="round"/>
  <rect x="24" y="147" width="112" height="9" rx="4.5" fill="var(--blue)"/>
</svg>`;

export function logo() {
  const box = document.createElement('div');
  box.innerHTML = LOGO;
  return box.firstChild;
}
