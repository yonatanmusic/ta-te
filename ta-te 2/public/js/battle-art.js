// Original art: the player's flying teacup, the Ancient Celestial Coffee Sphinx, and planetary skies.
const INK = '#0b0724';
const svg = (box, body) => `<svg viewBox="${box}" aria-hidden="true">${body}</svg>`;
const eyes = (x1, x2, y, c = '#ff3d6e') => `<g class="eyes" stroke="${c}" stroke-width="5" stroke-linecap="round"><path d="M${x1 - 7} ${y - 4} l13 6"/><path d="M${x2 + 7} ${y - 4} l-13 6"/></g>`;

// Flying teacup: open cup, friendly face, normal steam + notes. No fire.
export const SHIP = svg('0 0 160 140', `
  <defs>
    <linearGradient id="cup" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ff7a5c"/>
      <stop offset="1" stop-color="#e0283e"/>
    </linearGradient>
  </defs>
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
  // The Ancient Celestial Coffee Sphinx: a riddling, non-hostile guardian.
  svg('0 0 160 150', `<path d="M24 116 Q28 88 54 84 L55 58 Q45 43 54 26 Q70 4 96 22 Q113 33 105 58 L108 84 Q139 91 144 116 L137 137 H26z" fill="#d9b27a" stroke="${INK}" stroke-width="4"/>
    <path d="M45 65 Q25 78 14 111 Q40 108 59 91 M110 65 Q135 78 147 111 Q122 108 101 91" fill="#f2d5a1" stroke="${INK}" stroke-width="4"/>
    <path d="M51 27 Q80 4 109 27 L103 47 H57z" fill="#5b3427" stroke="${INK}" stroke-width="4"/>
    <path d="M59 42 Q80 54 101 42 L97 68 H63z" fill="#fff0d8" stroke="${INK}" stroke-width="3"/>
    <ellipse cx="69" cy="67" rx="6" ry="4" fill="#20122d"/><ellipse cx="91" cy="67" rx="6" ry="4" fill="#20122d"/>
    <path d="M73 82 Q80 87 87 82" fill="none" stroke="#20122d" stroke-width="3" stroke-linecap="round"/>
    <path d="M58 96 Q80 82 102 96 L113 131 H47z" fill="#6b3f28" stroke="${INK}" stroke-width="4"/>
    <path d="M62 103 Q80 112 98 103" fill="none" stroke="#f4d7a4" stroke-width="4"/>
    <path d="M67 120 Q80 127 93 120" fill="none" stroke="#ffc62e" stroke-width="4"/>
    <path d="M28 119 Q17 129 30 139 H53 L58 130 M132 119 Q143 129 130 139 H107 L102 130" fill="#d9b27a" stroke="${INK}" stroke-width="4"/>
    <path d="M72 13 Q80 3 88 13" fill="none" stroke="#fff0d8" stroke-width="4" stroke-linecap="round"/>
    <circle cx="80" cy="13" r="5" fill="#ffc62e" stroke="${INK}" stroke-width="2"/>`)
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
