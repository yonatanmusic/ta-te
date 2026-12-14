// Original art: the player's flying teacup, seven coffee rivals and their skies.
const INK = '#0b0724';
const svg = (box, body) => `<svg viewBox="${box}" aria-hidden="true">${body}</svg>`;
const eyes = (x1, x2, y, c = '#ff3d6e') => `<g class="eyes" stroke="${c}" stroke-width="5" stroke-linecap="round"><path d="M${x1 - 7} ${y - 4} l13 6"/><path d="M${x2 + 7} ${y - 4} l-13 6"/></g>`;

// Flying teacup matching boss style: open cup, friendly face, normal steam + notes, flame under base.
export const SHIP = svg('0 0 160 150', `
  <defs>
    <linearGradient id="cup" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ff7a5c"/>
      <stop offset="1" stop-color="#e0283e"/>
    </linearGradient>
  </defs>
  <!-- Flame under the base -->
  <g class="flame">
    <path d="M55 122 L30 134 L55 140z" fill="#ffc62e"/>
    <path d="M55 125 L38 132 L55 137z" fill="#fff"/>
  </g>
  <!-- Open teacup body -->
  <path d="M38 62 h84 l-10 50 q-3 14 -32 14 h0 q-29 0 -32 -14z" fill="url(#cup)" stroke="${INK}" stroke-width="3"/>
  <!-- Rim -->
  <ellipse cx="80" cy="62" rx="42" ry="8" fill="#ffc62e" stroke="${INK}" stroke-width="3"/>
  <!-- Handle -->
  <path d="M122 70 h6 a18 18 0 0 1 0 36 h-10" fill="none" stroke="#ff5a47" stroke-width="9" stroke-linecap="round"/>
  <!-- Normal steam lines -->
  <g fill="none" stroke="#9ff5e0" stroke-width="3" stroke-linecap="round" opacity="0.75">
    <path d="M52 48 c-8 -12 8 -18 0 -30"/>
    <path d="M80 46 c-6 -14 10 -16 2 -28"/>
    <path d="M108 50 c-8 -10 6 -16 0 -26"/>
  </g>
  <!-- Musical note steam -->
  <g fill="#9ff5e0" stroke="${INK}" stroke-width="1.5">
    <g transform="translate(64,28)">
      <ellipse cx="0" cy="0" rx="5" ry="3.6" transform="rotate(-20)"/>
      <rect x="3.5" y="-16" width="2" height="16"/>
      <path d="M5.5 -16 q1.2 3.5 4.5 5.5 q3.5 2.5 1 7 q0.5 -4.5 -5.5 -6.5z"/>
    </g>
    <g transform="translate(96,20)">
      <ellipse cx="0" cy="0" rx="4.5" ry="3.2" transform="rotate(-20)"/>
      <rect x="3" y="-14" width="1.8" height="14"/>
      <ellipse cx="13" cy="0" rx="4.5" ry="3.2" transform="rotate(-20)"/>
      <rect x="16" y="-14" width="1.8" height="14"/>
      <path d="M3 -14 l13 -1.8 v3.5 l-13 1.8z"/>
    </g>
  </g>
  <!-- Friendly face -->
  <circle cx="64" cy="88" r="6" fill="#bdfff0" stroke="${INK}" stroke-width="2.5"/>
  <circle cx="96" cy="88" r="6" fill="#bdfff0" stroke="${INK}" stroke-width="2.5"/>
  <circle cx="65" cy="87" r="2.2" fill="#0b0724"/>
  <circle cx="97" cy="87" r="2.2" fill="#0b0724"/>
  <path d="M70 102 q10 6 20 0" fill="none" stroke="#0b0724" stroke-width="2.5" stroke-linecap="round"/>
`);

export const BOSSES = [
  // 1: espresso-machine robot
  svg('0 0 140 140', `<path d="M48 108 l-10 26 M92 108 l10 26" stroke="#c9c2f5" stroke-width="9" stroke-linecap="round"/>
    <rect x="28" y="32" width="84" height="80" rx="16" fill="#8a7fd6" stroke="${INK}" stroke-width="3"/><rect x="38" y="14" width="64" height="22" rx="9" fill="#c9c2f5" stroke="${INK}" stroke-width="3"/>
    <path d="M70 14 V4" stroke="#c9c2f5" stroke-width="4"/><circle class="eyes" cx="70" cy="5" r="5" fill="#ff3d6e"/>
    <rect x="42" y="44" width="56" height="26" rx="13" fill="${INK}"/>${eyes(56, 84, 56)}
    <rect x="52" y="76" width="36" height="8" rx="4" fill="#4a3b2f"/><path d="M56 92 h28 l-5 16 h-18z" fill="#fff" stroke="${INK}" stroke-width="3"/>
    <path d="M28 70 H10 M112 70 h18" stroke="#c9c2f5" stroke-width="9" stroke-linecap="round"/><circle cx="10" cy="70" r="9" fill="#6b4a36"/><circle cx="130" cy="70" r="9" fill="#6b4a36"/>`),
  // 2: drip cone
  svg('0 0 140 140', `<path d="M16 30 h108 l-30 66 H46z" fill="#19c6a0" stroke="${INK}" stroke-width="3"/><ellipse cx="70" cy="30" rx="56" ry="11" fill="#6b4a36" stroke="${INK}" stroke-width="3"/>
    <path d="M22 44 h96" stroke="#bdfff0" stroke-width="5"/>${eyes(52, 88, 62)}<path d="M54 82 q16 -10 32 0" fill="none" stroke="${INK}" stroke-width="4"/>
    <rect x="34" y="96" width="72" height="12" rx="6" fill="#0f8d72" stroke="${INK}" stroke-width="3"/>
    <g class="drops" fill="#b07a52"><path d="M58 112 q8 12 0 15 q-8 -3 0 -15z"/><path d="M84 116 q7 10 0 13 q-7 -3 0 -13z"/></g>`),
  // 3: general french press
  svg('0 0 140 140', `<path d="M70 26 V10" stroke="#c9c2f5" stroke-width="6"/><circle cx="70" cy="9" r="7" fill="#ffc62e"/>
    <path d="M36 34 q34 -22 68 0z" fill="#2f7d46" stroke="${INK}" stroke-width="3"/><path d="M62 24 l8 -6 8 6 -8 5z" fill="#ffc62e"/>
    <rect x="36" y="34" width="68" height="94" rx="8" fill="#cfe9ff" fill-opacity=".3" stroke="#cfe9ff" stroke-width="4"/><rect x="40" y="76" width="60" height="48" rx="5" fill="#6b4a36"/>
    ${eyes(56, 84, 52)}<path d="M70 66 q-12 -8 -28 6 q18 4 28 -3 q10 7 28 3 q-16 -14 -28 -6z" fill="${INK}"/>
    <path d="M104 52 q28 0 26 30 t-26 26" fill="none" stroke="#c9c2f5" stroke-width="8"/><rect x="28" y="126" width="84" height="10" rx="5" fill="#2f7d46"/>`),
  // 4: cortado twins
  svg('0 0 160 140', [8, 84].map((x, i) => `<g class="twin t${i}"><path d="M${x} 46 h68 l-10 80 h-48z" fill="#f4f1ff" fill-opacity=".25" stroke="#f4f1ff" stroke-width="4"/>
    <path d="M${x + 5} 66 h58 l-7 56 h-44z" fill="${i ? '#c98d5c' : '#8b5a3c'}"/><path d="M${x + 4} 62 q15 -12 30 0 t30 0" fill="none" stroke="#fff1de" stroke-width="8"/>
    ${eyes(x + 22, x + 46, 88, '#ffe66b')}<path d="M${x + 22} 106 q12 ${i ? 10 : -8} 24 0" fill="none" stroke="${INK}" stroke-width="4"/>
    <circle cx="${x + 34}" cy="34" r="9" fill="${i ? '#19c6a0' : '#ff5a47'}" stroke="${INK}" stroke-width="3"/></g>`).join('')),
  // 5: percolator phantom
  svg('0 0 140 140', `<path d="M34 130 V62 q0 -40 36 -40 t36 40 v68 l-12 -12 -12 12 -12 -12 -12 12 -12 -12z" fill="#d9d4ff" fill-opacity=".85" stroke="${INK}" stroke-width="3"/>
    <rect x="54" y="6" width="32" height="18" rx="9" fill="#bfe8ff" stroke="${INK}" stroke-width="3"/><ellipse cx="55" cy="64" rx="11" ry="14" fill="${INK}"/><ellipse cx="85" cy="64" rx="11" ry="14" fill="${INK}"/>
    <circle class="eyes" cx="57" cy="66" r="5" fill="#19f0c0"/><circle class="eyes" cx="87" cy="66" r="5" fill="#19f0c0"/><ellipse cx="70" cy="94" rx="9" ry="12" fill="${INK}"/>
    <path d="M106 66 q26 -4 24 -30" fill="none" stroke="#d9d4ff" stroke-width="9" stroke-linecap="round"/><path d="M34 70 q-24 6 -26 28" fill="none" stroke="#d9d4ff" stroke-width="9" stroke-linecap="round"/>`),
  // 6: lord arabica
  svg('0 0 150 150', `<path class="cape" d="M38 56 L6 144 q68 -22 138 0 L112 56z" fill="#b3123f" stroke="${INK}" stroke-width="3"/>
    <ellipse cx="75" cy="80" rx="42" ry="54" fill="#6b3f28" stroke="${INK}" stroke-width="3"/><path d="M78 27 q-20 26 2 52 t-4 54" fill="none" stroke="#2c160b" stroke-width="6"/>
    <path d="M45 34 l-4 -28 17 16 17 -20 17 20 17 -16 -4 28z" fill="#ffc62e" stroke="${INK}" stroke-width="3"/><circle cx="75" cy="24" r="5" fill="#ff3d6e"/>
    ${eyes(60, 92, 66, '#ffb13d')}<path d="M54 100 q20 -14 40 0 l-8 -2 -6 8 -6 -9 -6 9 -6 -8z" fill="#fff" stroke="${INK}" stroke-width="2"/>`),
  // 7: moka queen
  svg('0 0 140 150', `<path d="M38 12 l10 14 22 -20 22 20 10 -14 v26 H38z" fill="#ffc62e" stroke="${INK}" stroke-width="3"/>
    <path d="M38 36 h64 l-12 44 H50z" fill="#e6e2ff" stroke="${INK}" stroke-width="3"/><path d="M50 80 h40 l18 60 H32z" fill="#a9a1e8" stroke="${INK}" stroke-width="3"/>
    <rect x="46" y="74" width="48" height="12" rx="5" fill="#ff5a47" stroke="${INK}" stroke-width="3"/><path d="M58 82 L52 140 M82 82 l6 58" stroke="#e6e2ff" stroke-width="3"/>
    ${eyes(58, 82, 54, '#c4145c')}<path d="M60 68 q10 6 20 0" fill="none" stroke="#c4145c" stroke-width="4"/>
    <path d="M100 42 q34 8 6 44" fill="none" stroke="${INK}" stroke-width="10"/><path d="M38 38 L14 34 l28 18z" fill="#e6e2ff" stroke="${INK}" stroke-width="3"/>`),
];

// One look per level: two sky colours, a neon accent and a planet.
const SKIES = [
  ['#120b38', '#4a1d6e', '#ff4d8d', '#5b4dff', 'city'],
  ['#071a3d', '#12606e', '#35f2d0', '#9b6bff', 'bubbles'],
  ['#062a22', '#1f6b3f', '#b6ff5c', '#f4ffb0', 'hills'],
  ['#1b1030', '#6b3a25', '#ffb13d', '#ff7a47', 'rocks'],
  ['#0a0a24', '#2d2a66', '#8fd6ff', '#d9d4ff', 'hills'],
  ['#240818', '#7a1233', '#ff5a47', '#ffc62e', 'city'],
  ['#05051a', '#3b1670', '#ff6be6', '#19f0c0', 'rocks'],
];

export function sky(stage) {
  const [top, low, neon, planet, land] = SKIES[stage - 1];
  const stars = Array.from({ length: 34 }, (_, i) => `<circle class="s${i % 3}" cx="${(i * 97) % 400}" cy="${(i * 53) % 230}" r="${i % 5 ? 1 : 2}"/>`).join('');
  const scenery = {
    city: [0, 34, 62, 92, 260, 296, 326, 362].map((x, i) => `<rect x="${x}" y="${230 - ((i * 37) % 70)}" width="30" height="80" fill="${INK}"/><rect x="${x + 8}" y="${242 - ((i * 37) % 70)}" width="5" height="8" fill="${neon}"/>`).join(''),
    hills: `<path d="M0 268 Q70 180 150 262 T300 240 T400 250 V300 H0z" fill="${INK}"/><path d="M0 268 Q70 180 150 262 T300 240 T400 250" fill="none" stroke="${neon}" stroke-width="2"/>`,
    bubbles: Array.from({ length: 12 }, (_, i) => `<circle cx="${(i * 71) % 400}" cy="${190 + ((i * 29) % 80)}" r="${6 + (i % 4) * 5}" fill="${neon}" opacity=".18"/>`).join(''),
    rocks: [[30, 250, 30], [110, 278, 20], [330, 240, 24], [380, 275, 34], [220, 285, 18]].map(([x, y, r]) => `<path d="M${x - r} ${y} l${r / 2} -${r} ${r} 4 ${r / 2} ${r} -${r} ${r * 0.7}z" fill="${INK}" stroke="${neon}" stroke-width="1.5"/>`).join(''),
  }[land];
  const grid = Array.from({ length: 11 }, (_, i) => `<path d="M200 248 L${i * 100 - 300} 330"/>`).join('') + [252, 260, 272, 290, 316].map((y) => `<path d="M0 ${y} H400"/>`).join('');
  return `<svg class="sky" viewBox="0 0 400 320" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient id="sky${stage}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${low}"/></linearGradient></defs>
    <rect width="400" height="320" fill="url(#sky${stage})"/><g class="stars" fill="#fff">${stars}</g>
    <circle cx="70" cy="112" r="34" fill="${planet}" opacity=".5"/><ellipse cx="70" cy="112" rx="58" ry="9" fill="none" stroke="${neon}" stroke-width="2" transform="rotate(-16 70 112)"/>
    ${scenery}<g stroke="${neon}" stroke-width="1" opacity=".45">${grid}</g></svg>`;
}
