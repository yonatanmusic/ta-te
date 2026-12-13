import { t, lang, setLang, store } from './i18n.js';
import { h, button, strip, cellBlock, cellName } from './ui.js';
import { logo } from './logo.js';
import { CELLS, LEVELS } from './rhythm.js';
import { play } from './audio.js';
import { practice } from './practice.js';
import { battle, stages } from './battle.js';
import { STAGES } from './battle-rules.js';
import { hostSetup, joinSetup, game, savedGame } from './party.js';

const root = document.getElementById('main');
const header = document.getElementById('top');
let cleanup = null;

const theme = () => document.documentElement.dataset.theme;
function setTheme(next) { document.documentElement.dataset.theme = next; store.set('theme', next); }
setTheme(store.get('theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));

function home() {
  let playing = null;
  const demo = ['q', 'ee', 'ssss', 'q'];
  const view = strip(demo);
  const hear = button(t('listen'), () => {
    playing?.stop();
    playing = play(demo, { onNote: (n) => view.light(n), onEnd: () => view.light(null) });
  }, 'quiet');
  const mode = (id, cls = '') => h('a', { href: `#${id}`, class: `mode mode-${id} ${cls}` },
    h('strong', {}, t(`${id}It`)), h('span', {}, t(`${id}Hint`)));
  root.replaceChildren(
    h('div', { class: 'welcome' }, logo(), h('h1', { class: 'hero' }, t('tagline'))),
    view, hear,
    h('a', { class: 'battle-link', href: '#battle' }, h('strong', {}, t('battleTitle')), h('span', {}, t('battleHint'))),
    h('nav', { class: 'modes' }, mode('say', 'big'), mode('match'), mode('build'), mode('tap')),
    h('p', {}, h('a', { class: 'btn', href: '#chart' }, t('chart'))),
    h('section', { class: 'party', hidden: true }, h('h2', {}, t('compete')),
      h('div', { class: 'actions' },
        h('a', { class: 'btn primary', href: '#join' }, t('joinGame')),
        h('a', { class: 'btn', href: '#host' }, t('hostGame')),
        savedGame() && h('a', { class: 'btn', href: '#game' }, `${t('code')} ${savedGame().code}`))));
  // Team games need the game server. A static-only upload has none, so hide them there.
  fetch('/api/rooms/0000').then((res) => {
    if (res.headers.get('content-type')?.includes('json')) root.querySelector('.party')?.removeAttribute('hidden');
  }).catch(() => {});
  return () => playing?.stop();
}

// Every figure, grouped by level, to learn and to hear.
function chart() {
  let playing = null;
  const meterFor = (id) => (id.startsWith('c') ? '6/8' : '4/4');
  root.replaceChildren(h('h1', {}, t('chart')), h('p', {}, t('chartHint')),
    ...LEVELS.flatMap((level) => [h('h2', {}, `${t('level')} ${level}`),
      h('div', { class: 'figures', dir: 'ltr' }, Object.keys(CELLS).filter((id) => CELLS[id].level === level).map((id) =>
        h('button', { type: 'button', class: 'brick', 'aria-label': cellName(id),
          onclick: () => { playing?.stop(); playing = play([id], { meter: meterFor(id) }); } },
          h('small', {}, id.startsWith('c') ? '6/8' : ''), cellBlock(id))))]));
  return () => playing?.stop();
}

function render() {
  cleanup?.();
  cleanup = null;
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'he' ? 'rtl' : 'ltr';
  document.title = t('appName');
  header.replaceChildren(
    h('a', { href: '#', class: 'brand', 'aria-label': t('home') }, logo(), t('appName')),
    h('div', {},
      button(t('language'), () => { setLang(lang === 'he' ? 'en' : 'he'); render(); }, 'quiet', { lang: lang === 'he' ? 'en' : 'he' }),
      button('', () => setTheme(theme() === 'dark' ? 'light' : 'dark'), 'theme', { 'aria-label': t('theme'), title: t('theme') })));
  const [page, arg] = location.hash.slice(1).split('/');
  document.body.classList.toggle('in-battle', page === 'battle' && Boolean(STAGES[arg - 1]));
  if (['say', 'match', 'build', 'tap'].includes(page)) cleanup = practice(root, page);
  else if (page === 'battle' && STAGES[arg - 1]) cleanup = battle(root, Number(arg));
  else if (page === 'battle') stages(root);
  else if (page === 'chart') cleanup = chart();
  else if (page === 'host') hostSetup(root);
  else if (page === 'join') joinSetup(root, arg);
  else if (page === 'game') cleanup = game(root);
  else cleanup = home();
}

addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
render();
