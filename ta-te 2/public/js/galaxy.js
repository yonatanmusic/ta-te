// The home page: a star map of the planets watched over by the Ancient Celestial Coffee Sphinx. (refresh-spirals-v2)
import { t, lang, store } from './i18n.js?v=23';
import { h } from './ui.js';
import { STAGES } from './battle-rules.js';
import { GUARDIANS, SHIP, planetLook } from './battle-art.js?v=19';
import { logo } from './logo.js';
import { tutorial, helpButton } from './tutorial.js';
let teacherCanOpenAll=false;
let permissionLoaded=false;
addEventListener('ta-te:profile-scope-changed',()=>{teacherCanOpenAll=false;permissionLoaded=false;});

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
export const unlocked = (n) => n === 1 || owned(n - 1) || owned(n) || (teacherCanOpenAll && store.get('openAll') === '1');
export const bossLook = (n) => ({ art: GUARDIANS[(n - 1) % GUARDIANS.length].art, hue: 0 });

const XS = [28, 68, 40, 72, 32, 58];
const STEP = 150;
const GALAXY_SIZE = 6;

const art = (markup, cls, style) => { const d = h('div', { class: cls, style }); d.innerHTML = markup; return d; };

function galaxyArt(count) {
  const height = count * STEP + 160;
  const stars = Array.from({ length: 110 }, (_, i) => {
    const x = (i * 47 + (i % 5) * 13) % 100;
    const y = (i * 73 + (i % 9) * 19) % height;
    const r = i % 6 === 0 ? 1.5 : 0.8;
    return `<circle cx="${x}%" cy="${y}" r="${r}" fill="#fff" opacity="${0.35 + (i % 4) * 0.12}"/>`;
  }).join('');

  const rocks = Array.from({ length: 18 }, (_, i) => {
    const x = 8 + (i * 47) % 84;
    const y = 30 + (i * 137) % (height - 60);
    const r = 1.6 + (i % 3);
    return `<ellipse cx="${x}%" cy="${y}" rx="${r}" ry="${(r * 0.65).toFixed(1)}" fill="${i % 2 ? '#b7a48a' : '#7e7468'}" opacity=".55"/>`;
  }).join('');

  const comets = [[18, height * 0.22, 46, -18], [78, height * 0.61, -40, 14], [62, height * 0.9, 36, -10]].map(([x, y, dx, dy], i) => {
    const c = ['#ffd2a8', '#fff6d8', '#c8e7ff'][i];
    const trail = Array.from({ length: 9 }, (_, j) => {
      const t = (j + 1) / 10;
      const px = x - dx * 0.15 * t;
      const py = y - dy * t;
      const r = 1.8 - t * 1.2;
      return `<circle cx="${px}%" cy="${py}" r="${r.toFixed(2)}" fill="${c}" opacity="${(0.42 * (1 - t)).toFixed(2)}"/>`;
    }).join('');
    return `<g opacity=".95">
      <path d="M${x}% ${y} Q${x - dx * .08}% ${y - dy * .55} ${x - dx * .15}% ${y - dy}" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round" opacity=".12"/>
      <path d="M${x}% ${y} Q${x - dx * .08}% ${y - dy * .55} ${x - dx * .15}% ${y - dy}" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round" opacity=".42"/>
      ${trail}<circle cx="${x}%" cy="${y}" r="2.5" fill="${c}" />
    </g>`;
  }).join('');

  const sky = `<svg class="sky-layer" width="100%" height="${height}" aria-hidden="true"><rect width="100%" height="100%" fill="#000"/>${stars}${rocks}${comets}</svg>`;

  const bands = Array.from({ length: Math.ceil(count / GALAXY_SIZE) }, (_, g) => {
    const top = g * GALAXY_SIZE * STEP;
    const bandHeight = GALAXY_SIZE * STEP + 40;
    const hue = ['#d7a0ff', '#8fd4ff', '#ffc48a', '#ff9ec4', '#9eecc8'][g % 5];
    const deep = ['#6d4ad4', '#2f7ea8', '#c45a32', '#a84a78', '#2e8a72'][g % 5];
    const cloudPositions = [
      [50, 50, 47, 46, 0.34],
      [31, 28, 27, 22, 0.34],
      [68, 34, 30, 25, 0.30],
      [39, 63, 34, 29, 0.30],
      [67, 72, 29, 24, 0.27],
      [51, 17, 24, 17, 0.20],
      [20, 48, 18, 24, 0.18],
      [81, 53, 18, 26, 0.18],
      [54, 88, 24, 15, 0.16],
    ];
    const clouds = cloudPositions.map(([x, y, rx, ry, opacity], i) => {
      const color = i % 3 === 0 ? '#fff0d8' : (i % 2 === 0 ? deep : hue);
      return `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#cloud${g}${i})" opacity="${opacity}"/>`;
    }).join('');
    const gradients = cloudPositions.map((_, i) => {
      const color = i % 3 === 0 ? '#fff0d8' : (i % 2 === 0 ? deep : hue);
      return `<radialGradient id="cloud${g}${i}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="${color}" stop-opacity=".95"/>
        <stop offset="38%" stop-color="${color}" stop-opacity=".52"/>
        <stop offset="72%" stop-color="${color}" stop-opacity=".14"/>
        <stop offset="100%" stop-color="${color}" stop-opacity="0"/>
      </radialGradient>`;
    }).join('');
    return `<div class="galaxy-spiral" style="top:${top}px;height:${bandHeight}px">
      <svg viewBox="0 0 100 100" width="100%" height="100%" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          ${gradients}
          <radialGradient id="galaxyFade${g}" cx="50%" cy="48%" r="68%">
            <stop offset="0%" stop-color="${hue}" stop-opacity=".20"/>
            <stop offset="58%" stop-color="${deep}" stop-opacity=".10"/>
            <stop offset="100%" stop-color="#000" stop-opacity="0"/>
          </radialGradient>
          <filter id="nebulaBlur${g}" x="-35%" y="-35%" width="170%" height="170%">
            <feGaussianBlur stdDeviation="2.8"/>
          </filter>
        </defs>
        <ellipse cx="50" cy="50" rx="49" ry="49" fill="url(#galaxyFade${g})"/>
        <g filter="url(#nebulaBlur${g})">${clouds}</g>
        <ellipse cx="50" cy="48" rx="19" ry="17" fill="${hue}" opacity=".13" filter="url(#nebulaBlur${g})"/>
      </svg>
    </div>`;
  }).join('');
  return sky + bands;
}

function showAssignmentNotice(root) {
  fetch('/api/education/me',{credentials:'same-origin'}).then(r=>r.ok?r.json():null).then(async me=>{
    if(!me?.studentClasses?.length)return;
    const active=me.studentClasses.filter(c=>c.status==='active');
    const lists=await Promise.all(active.map(c=>fetch('/api/classes/'+c.id+'/assignments',{credentials:'same-origin'}).then(r=>r.ok?r.json():{assignments:[]}).catch(()=>({assignments:[]})).then(x=>({className:c.name,assignments:x.assignments||[]}))));
    const pending=lists.flatMap(x=>x.assignments.map(a=>({...a,className:x.className}))).filter(a=>!a.completedAt);
    const assignment=pending.find(a=>{
      try{return localStorage.getItem('ta-te:assignment-notice:'+a.id)!=='dismissed';}catch{return true;}
    });
    if(!assignment)return;
    const backdrop=h('div',{class:'assignment-notice-backdrop'});
    const close=()=>backdrop.remove();
    const dismiss=()=>{
      try{localStorage.setItem('ta-te:assignment-notice:'+assignment.id,'dismissed');}catch{}
      close();
    };
    const title=lang==='he'?'משימת מקצב חדשה':'New rhythm assignment';
    const description=lang==='he'
      ? 'המורה שלך פרסם משימה חדשה. אפשר לפתוח אותה עכשיו ולתרגל את המקצב.'
      : 'Your teacher has posted a rhythm assignment. Open it now to practise the assigned rhythm.';
    const meta=assignment.className+' · '+(lang==='he'?'שלב':'Level')+' '+assignment.level+' · '+assignment.meter;
    backdrop.append(h('section',{class:'assignment-notice',role:'dialog','aria-modal':'true','aria-labelledby':'assignment-notice-title'},
      h('p',{class:'eyebrow'},lang==='he'?'תא־תה · למידה':'Ta-Te · Education'),
      h('h2',{id:'assignment-notice-title'},title),
      h('h3',{},assignment.title),
      h('p',{},description),
      h('p',{class:'note'},meta),
      h('div',{class:'actions'},
        h('a',{class:'btn primary',href:'/#assignment/'+assignment.id,onclick:dismiss},lang==='he'?'לפתיחת המשימה':'Open assignment'),
        h('button',{class:'btn quiet',type:'button',onclick:dismiss},lang==='he'?'אחר כך':'Later')
      )
    ));
    root.append(backdrop);
    backdrop.querySelector('a')?.focus();
  }).catch(()=>{});
}

export function galaxy(root) {
  if(!permissionLoaded){
    permissionLoaded=true;
    fetch('/api/education/me',{credentials:'same-origin'}).then(r=>r.ok?r.json():null).then(me=>{
      teacherCanOpenAll=Boolean(me?.isTeacher||me?.isOwner);
      galaxy(root);
    }).catch(()=>{teacherCanOpenAll=false;galaxy(root);});
  }
  const count = STAGES.length;
  const have = STAGES.filter((_, i) => owned(i + 1)).length;
  const next = STAGES.findIndex((_, i) => !owned(i + 1)) + 1 || count;
  const localStars = STAGES.reduce((sum, _, i) => sum + stars(i + 1), 0);
  const localTeas = STAGES.filter((_, i) => store.get(`tea${i + 1}`) === '1').length;
  const rpValue = h('strong', {}, String(Number(store.get('rp') || 0)));
  const teaValue = h('strong', {}, String(localTeas));
  const starValue = h('strong', {}, String(localStars));
  const stats = h('div', { class: 'empire-stats' },
    h('span', {}, t('rhythmPoints'), rpValue), h('span', {}, t('teaHarvests'), teaValue), h('span', {}, t('starsTotal'), starValue));
  fetch('/api/progress').then((res) => res.ok ? res.json() : null).then((data) => {
    if (!data) return;
    rpValue.textContent = String(data.rhythmPoints);
    teaValue.textContent = String(data.teas.length);
    starValue.textContent = String(data.planets.reduce((sum, p) => sum + p.stars, 0));
    store.set('rp', data.rhythmPoints);
    data.planets.forEach((p) => store.set(`won${p.stage}`, Math.max(stars(p.stage), p.stars)));
    data.teas.forEach((id) => store.set(`tea${id}`, '1'));
  }).catch(() => {});
  const at = (n) => [XS[(n - 1) % XS.length], (n - 1) * STEP + 70];

  const galaxyOf = (n) => Math.floor((n - 1) / GALAXY_SIZE);
  const lines = STAGES.slice(1).map((_, i) => {
    const [x1, y0] = at(i + 1), [x2, y3] = at(i + 2);
    const y1 = y0 + 34, y2 = y3 + 34;
    const sameGalaxy = galaxyOf(i + 1) === galaxyOf(i + 2);
    const mine = owned(i + 1) && owned(i + 2);
    const W = 340, gap = 54;
    const ax = x1 / 100 * W, bx = x2 / 100 * W;
    const dx = bx - ax, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    const xA = (ax + ux * gap) / W * 100, yA = y1 + uy * gap;
    const xB = (bx - ux * gap) / W * 100, yB = y2 - uy * gap;
    return `<line x1="${xA}%" y1="${yA}" x2="${xB}%" y2="${yB}" stroke="${mine ? '#b8fff0' : '#d7d3c4'}" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="1.5 8" opacity="${sameGalaxy ? 0.85 : 0.4}"/>`;
  }).join('');

  const planets = STAGES.map((s, i) => {
    const n = i + 1;
    const [x, y] = at(n);
    const open = unlocked(n);
    const guardian = GUARDIANS[n - 1];
    const boss = guardian.art;
    const look = planetLook(n);
    const inside = [
      (() => {
        const ringCount = [0, 1, 0, 0, 2, 0, 0, 0, 1, 0, 0, 0, 0, 2, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 2, 0, 1, 0][i] || 0;
        const ringAngles = [-18, 24];
        const ringLayers = Array.from({ length: ringCount }, (_, ringIndex) => {
          const width = 174 + ringIndex * 24;
          const height = 42 + ringIndex * 8;
          const angle = ringAngles[ringIndex];
          const style = `width:${width}%;height:${height}%;transform:translate(-50%,-50%) rotate(${angle}deg)`;
          return [
            h('i', { class: 'ring back', style, 'aria-hidden': 'true' }),
            h('i', { class: 'ring front', style, 'aria-hidden': 'true' }),
          ];
        }).flat();
        return h('span', { class: 'planet-system' },
          ...ringLayers.filter((_, ringIndex) => ringIndex % 2 === 0),
          h('span', { class: 'planet', style: `--c:${look.color};--planet-light:${look.light};--planet-accent:${look.accent};--planet-pattern:${look.pattern}` }),
          ...ringLayers.filter((_, ringIndex) => ringIndex % 2 === 1));
      })(),
      art(boss, 'guard'),
      owned(n) ? art('<svg viewBox="0 0 40 46"><path d="M8 2v44" stroke="#fff" stroke-width="3"/><path d="M9 4h28l-7 10 7 10H9z" fill="#19f0c0"/><path d="M15 11h11v5a5.500 5.500 0 0 1-11 0z" fill="#0b0724"/></svg>', 'flag') : null,
      h('span', { class: 'label' }, h('strong', {}, stageName(n)),
        h('small', { class: 'guardian-name' }, lang === 'he' ? guardian.he : guardian.name),
        h('span', { dir: 'ltr' }, s.meters.join('  ')),
        h('span', { class: 'planet-stars', dir: 'ltr', 'aria-label': `${stars(n)} / 3 stars` }, [1, 2, 3].map((v) => h('i', { class: v <= stars(n) ? 'full' : '' }, '★'))),
        owned(n) ? h('em', {}, teaName(n)) : null),
      n === next && open ? art(SHIP, `here skin-${store.get('cupSkin') || 'default'} accessory-${store.get('cupAccessory') || 'none'}`) : null,
    ];
    const cls = `node${owned(n) ? ' mine' : ''}${open ? '' : ' locked'}${n === next ? ' next' : ''}`;
    const style = `left:${x}%; top:${y}px`;
    return open ? h('a', { class: cls, style, href: `#battle/${n}` }, inside)
      : h('div', { class: cls, style, 'aria-label': `${stageName(n)}, ${t('locked')}` }, inside);
  });

  const map = h('div', { class: 'galaxy', dir: 'ltr', style: `height:${count * STEP + 160}px; background:#000` });
  const layer = h('div', { class: 'nodes-layer' });
  layer.append(...planets);
  map.innerHTML = galaxyArt(count) + `<svg class="routes" width="100%" height="100%" aria-hidden="true">${lines}</svg>`;
  map.append(layer);
  const openAll = teacherCanOpenAll && store.get('openAll') === '1';
  const party = h('a', { class: 'btn party', href: '#host' }, t('hostGame'));
  const join = h('a', { class: 'btn party', href: '#join' }, t('joinGame'));
  root.replaceChildren(
    h('section', { class: 'empire' }, logo(),
      h('div', {}, h('h1', {}, t('empire')), h('p', {}, t('territory', { a: have, b: count })), stats,
        h('div', { class: 'territory', dir: 'ltr' }, STAGES.map((_, i) => h('i', { class: owned(i + 1) ? 'mine' : '' }))))),
    h('nav', { class: 'dockbar' }, h('a', { class: 'btn', href: '#say' }, t('train')), party, join, h('a', { class: 'btn', href: '#chart' }, t('chart')), h('a', { class: 'btn', href: '#shop' }, t('shopTitle')), h('a', { class: 'btn', href: '#account' }, t('account')), helpButton(root)),
    map,
    teacherCanOpenAll ? h('p', {}, h('button', { type: 'button', class: 'btn quiet', 'aria-pressed':String(openAll), onclick: () => { store.set('openAll', openAll ? '0' : '1'); galaxy(root); } }, t(openAll ? 'lockAll' : 'openAll'))) : null);
  tutorial(root);
  showAssignmentNotice(root);
  fetch('/api/rooms/0000').then((res) => {
    if (res.headers.get('content-type')?.includes('json')) { party.hidden = false; join.hidden = false; }
  }).catch(() => {});  if (next > 2) requestAnimationFrame(() => map.querySelector('.next')?.scrollIntoView({ block: 'center' }));
}
