// On-page logo: exact same flying teacup as the battle character. (refresh)
export const LOGO = `<svg class="teacup" viewBox="0 0 160 140" aria-hidden="true">
  <defs>
    <linearGradient id="cupLogo" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ff7a5c"/>
      <stop offset="1" stop-color="#e0283e"/>
    </linearGradient>
  </defs>
  <path d="M38 62 h84 l-10 50 q-3 14 -32 14 h0 q-29 0 -32 -14z" fill="url(#cupLogo)" stroke="#0b0724" stroke-width="3"/>
  <ellipse cx="80" cy="62" rx="42" ry="8" fill="#ffc62e" stroke="#0b0724" stroke-width="3"/>
  <path d="M122 70 h6 a18 18 0 0 1 0 36 h-10" fill="none" stroke="#ff5a47" stroke-width="9" stroke-linecap="round"/>
  <g fill="none" stroke="#9ff5e0" stroke-width="3" stroke-linecap="round" opacity="0.75">
    <path d="M52 48 c-8 -12 8 -18 0 -30"/>
    <path d="M80 46 c-6 -14 10 -16 2 -28"/>
    <path d="M108 50 c-8 -10 6 -16 0 -26"/>
  </g>
  <g fill="#9ff5e0" stroke="#0b0724" stroke-width="1.5">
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
  <circle cx="64" cy="88" r="6" fill="#bdfff0" stroke="#0b0724" stroke-width="2.5"/>
  <circle cx="96" cy="88" r="6" fill="#bdfff0" stroke="#0b0724" stroke-width="2.5"/>
  <circle cx="65" cy="87" r="2.2" fill="#0b0724"/>
  <circle cx="97" cy="87" r="2.2" fill="#0b0724"/>
  <path d="M70 102 q10 6 20 0" fill="none" stroke="#0b0724" stroke-width="2.5" stroke-linecap="round"/>
</svg>`;

export function logo() {
  const box = document.createElement('div');
  box.innerHTML = LOGO;
  return box.firstChild;
}
