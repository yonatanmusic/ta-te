// STYLE MATCH 1797269228.003395\n// FORCE 1797269014.5813935\n// FORCE ASSET UPLOAD 1797268629
// This block exists solely to change the file hash so Cloudflare uploads it.
// xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
// The home page: a star map of the planets the coffee bosses are guarding. (refresh-spirals-v2)
import { t, lang, store } from './i18n.js';
import { h } from './ui.js';
import { STAGES } from './battle-rules.js';
import { BOSSES, SHIP } from './battle-art.js';
import { logo } from './logo.js';

const TEAS = [
  ['צ׳אי רחוב', 'Street chai'], ['נענע ירחית', 'Moon mint'], ['ג׳ינג׳ר שביטים', 'Comet ginger'], ['מאצ׳ה סייבר', 'Cyber matcha'],
  ['ארל גריי אסטרואידים', 'Asteroid Earl Grey'], ['יסמין הדממה', 'Silent jasmine'], ['אולונג זוהר', 'Glowing oolong'], ['לואיזה של הגלים', 'Tidal verbena'],
  ['היביסקוס ערפילית', 'Nebula hibiscus'], ['עלי כסף', 'Silver needle'], ['לפסנג עשן כוכבים', 'Stardust lapsang'], ['רויבוס מאדים', 'Martian rooibos'],
  ['דארג׳ילינג טבעות', 'Ring Darjeeling'], ['גנמאייצ׳ה מטאורים', 'Meteor genmaicha'], ['תה לבן של קוואזר', 'Quasar white'], ['סנצ׳ה על־חלל', 'Hyperspace sencha'],
  ['תה פרפר חור שחור', 'Black-hole butterfly pea'], ['פו־אר הריק', 'Void pu-erh'], ['צ׳אי כוכבי זהב', 'Golden star chai'], ['יסמין גלקסיה', 'Galaxy jasmine'],
  ['מאצ׳ה נבולה', 'Nebula matcha'], ['אולונג אסטרואיד', 'Asteroid oolong'], ['רויבוס שביט', 'Comet rooibos'], ['דארג׳ילינג קוואזר', 'Quasar Darjeeling'],
  ['גנמאייצ׳ה חור שחור', 'Black-hole genmaicha'], ['סנצ׳ה ערפילית', 'Nebula sencha'], ['תה לבן גלקסי', 'Galaxy white'], ['לפסנג על־חלל', 'Hyperspace lapsang'],
  ['פו־אר זוהר', 'Glowing pu-erh'], ['תה פרפר קוואזר', 'Quasar butterfly pea'],
];
export const teaName = (n) => TEAS[n - 1][lang === 'he' ? 0 : 1];

const HEBREW = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ז׳', 'ח׳', 'ט׳', 'י׳', 'י״א', 'י״ב', 'י״ג', 'י״ד', 'ט״ו', 'ט״ז', 'י״ז', 'י״ח', 'י״ט', 'כ׳', 'כ״א', 'כ״ב', 'כ״ג', 'כ״ד', 'כ״ה', 'כ״ו', 'כ״ז', 'כ״ח', 'כ״ט', 'ל׳'];
export const stageName = (n) => `${t('level')} ${lang === 'he' ? HEBREW[n - 1] : n}`;

export const stars = (n) => Number(store.get(`won${n}`) || 0);
export const owned = (n) => stars(n) > 0;
export const unlocked = (n) => n === 1 || owned(n - 1) || owned(n) || store.get('openAll') === '1';
export const bossLook = (n) => ({ art: BOSSES[(n - 1) % BOSSES.length], hue: Math.floor((n - 1) / BOSSES.length) * 115 });

const PLANETS = ['#ff5a8a', '#35d6c0', '#9be15d', '#ffb13d', '#7aa7ff', '#ff6b57', '#c58bff', '#4fd1ff', '#ffd84d'];
const XS = [24, 68, 44, 76, 32, 60];
const STEP = 150;
const GALAXY_SIZE = 6;

const art = (markup, cls, style) => { const d = h('div', { class: cls, style }); d.innerHTML = markup; return d; };

function galaxyArt(count) {
  const height = count * STEP + 40;
  // Stars
  const stars = Array.from({ length: 90 }, (_, i) => {
    const x = (i * 41 + (i % 5) * 17) % 100;
    const y = (i * 67 + (i % 9) * 13) % height;
    const r = i % 5 === 0 ? 1.6 : 0.9;
    return `<circle cx="${x}%" cy="${y}" r="${r}" fill="#fff" opacity="${0.55 + (i % 3) * 0.15}"/>`;
  }).join('');
  const bg = `<svg class="galaxy-bg" width="100%" height="${height}" style="position:absolute;inset:0;pointer-events:none;z-index:0">
    <rect width="100%" height="100%" fill="#000"/>
    ${stars}
  </svg>`;

  // Stylized galaxy arms (matching the bold neon outline style of the characters)
  const spirals = Array.from({ length: Math.ceil(count / GALAXY_SIZE) }, (_, g) => {
    const top = g * GALAXY_SIZE * STEP + 10;
    const h = GALAXY_SIZE * STEP - 10;
    const color = ['#ff5a8a', '#35d6c0', '#9be15d', '#ffb13d', '#7aa7ff'][g % 5];
    return `<div class="galaxy-spiral" style="position:absolute;left:0;right:0;top:${top}px;height:${h}px;pointer-events:none;z-index:0;opacity:0.7">
      <svg viewBox="0 0 240 240" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
        <defs>
          <radialGradient id="core${g}" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="${color}" stop-opacity="0.9"/>
            <stop offset="70%" stop-color="${color}" stop-opacity="0.2"/>
            <stop offset="100%" stop-color="${color}" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <!-- Soft core glow -->
        <circle cx="120" cy="120" r="28" fill="url(#core${g})"/>
        <!-- Two sweeping galaxy arms, bold outlines like the characters -->
        <path d="M120 120 Q80 40 40 60 Q20 90 50 130 Q90 170 120 120" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round" opacity="0.85"/>
        <path d="M120 120 Q160 200 200 180 Q220 150 190 110 Q150 70 120 120" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round" opacity="0.85"/>
        <path d="M120 120 Q70 80 60 100" fill="none" stroke="${color}" stroke-width="2.5" opacity="0.5"/>
        <path d="M120 120 Q170 160 180 140" fill="none" stroke="${color}" stroke-width="2.5" opacity="0.5"/>
        <!-- Bright center -->
        <circle cx="120" cy="120" r="6" fill="#fff" stroke="${color}" stroke-width="2"/>
      </svg>
    </div>`;
  }).join('');

  return bg + spirals;
}

export function galaxy(root) {
  const count = STAGES.length;
  const have = STAGES.filter((_, i) => owned(i + 1)).length;
  const next = STAGES.findIndex((_, i) => !owned(i + 1)) + 1 || count;
  const at = (n) => [XS[(n - 1) % XS.length], (n - 1) * STEP + 70];

  const galaxyOf = (n) => Math.floor((n - 1) / GALAXY_SIZE);
  const lines = STAGES.slice(1).map((_, i) => {
    const [x1, y1] = at(i + 1), [x2, y2] = at(i + 2);
    const sameGalaxy = galaxyOf(i + 1) === galaxyOf(i + 2);
    const mine = owned(i + 1) && owned(i + 2);
    const opacity = sameGalaxy ? (mine ? 0.9 : 0.35) : 0.12;
    const width = sameGalaxy ? (mine ? 3 : 1.5) : 1;
    return `<line x1="${x1}%" y1="${y1}" x2="${x2}%" y2="${y2}" stroke="${mine ? '#19f0c0' : '#aaa'}" stroke-width="${width}" opacity="${opacity}"/>`;
  }).join('');

  const planets = STAGES.map((s, i) => {
    const n = i + 1;
    const [x, y] = at(n);
    const open = unlocked(n);
    const { art: boss, hue } = bossLook(n);
    const inside = [
      h('span', { class: `planet${i % 3 === 1 ? ' ringed' : ''}`, style: `--c:${PLANETS[i % PLANETS.length]}` }),
      owned(n) ? art('<svg viewBox="0 0 40 46"><path d="M8 2v44" stroke="#fff" stroke-width="3"/><path d="M9 4h28l-7 10 7 10H9z" fill="#19f0c0"/><path d="M15 11h11v5a5.500 5.500 0 0 1-11 0z" fill="#0b0724"/></svg>', 'flag')
        : art(boss, 'guard', `filter:hue-rotate(${hue}deg)`),
      h('span', { class: 'label' }, h('strong', {}, stageName(n)), h('span', { dir: 'ltr' }, s.meters.join('  ')),
        owned(n) ? h('em', {}, teaName(n)) : null),
      n === next && open ? art(SHIP, 'here') : null,
    ];
    const cls = `node${owned(n) ? ' mine' : ''}${open ? '' : ' locked'}${n === next ? ' next' : ''}`;
    const style = `left:${x}%; top:${y}px`;
    return open ? h('a', { class: cls, style, href: `#battle/${n}` }, inside)
      : h('div', { class: cls, style, 'aria-label': `${stageName(n)}, ${t('locked')}` }, inside);
  });

  const map = h('div', { class: 'galaxy', dir: 'ltr', style: `height:${count * STEP + 40}px; background:#000` });
  map.innerHTML = galaxyArt(count) + `<svg class="routes" width="100%" height="100%" style="position:absolute;inset:0;z-index:0">${lines}</svg>`;
  map.append(...planets);
  const openAll = store.get('openAll') === '1';
  const party = h('a', { class: 'btn party', href: '#host', hidden: true }, t('compete'));
  const join = h('a', { class: 'btn party', href: '#join', hidden: true }, t('joinGame'));
  root.replaceChildren(
    h('section', { class: 'empire' }, logo(),
      h('div', {}, h('h1', {}, t('empire')), h('p', {}, t('territory', { a: have, b: count })),
        h('div', { class: 'territory', dir: 'ltr' }, STAGES.map((_, i) => h('i', { class: owned(i + 1) ? 'mine' : '' }))))),
    h('nav', { class: 'dockbar' }, h('a', { class: 'btn', href: '#say' }, t('train')), party, join, h('a', { class: 'btn', href: '#chart' }, t('chart'))),
    map,
    h('p', {}, h('button', { type: 'button', class: 'btn quiet', onclick: () => { store.set('openAll', openAll ? '0' : '1'); galaxy(root); } }, t(openAll ? 'lockAll' : 'openAll'))));
  fetch('/api/rooms/0000').then((res) => {
    if (res.headers.get('content-type')?.includes('json')) { party.hidden = false; join.hidden = false; }
  }).catch(() => {});
  if (next > 2) requestAnimationFrame(() => map.querySelector('.next')?.scrollIntoView({ block: 'center' }));
}
