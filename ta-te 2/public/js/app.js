import { t, lang, setLang, store } from './i18n.js?v=22';
import { h, button, cellBlock, cellName } from './ui.js';
import { logo } from './logo.js';
import { CELLS, LEVELS } from './rhythm.js';
import { play } from './audio.js';
import { practice } from './practice.js';
import { battle } from './battle.js?v=20';
import { galaxy } from './galaxy.js?v=20';
import { accountPage } from './account.js?v=22';
import { shopPage } from './shop.js?v=20';
import { STAGES } from './battle-rules.js';
import { hostSetup, joinSetup, game } from './party.js';

const root = document.getElementById('main');
const header = document.getElementById('top');
let cleanup = null;

const theme = () => document.documentElement.dataset.theme;
function setTheme(next) { document.documentElement.dataset.theme = next; store.set('theme', next); }
setTheme(store.get('theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));

// Every figure, grouped by level, to learn and to hear.
function chart() {
  let playing = null;
  const meterFor = (id) => (id.startsWith('c') ? '6/8' : id.startsWith('x') ? '17/16' : '4/4');
  root.replaceChildren(h('h1', {}, t('chart')), h('p', {}, t('chartHint')),
    ...LEVELS.flatMap((level) => [h('h2', {}, `${t('level')} ${level}`),
      h('div', { class: 'figures', dir: 'ltr' }, Object.keys(CELLS).filter((id) => CELLS[id].level === level).map((id) =>
        h('button', { type: 'button', class: 'brick', 'aria-label': cellName(id),
          onclick: () => { playing?.stop(); playing = play([id], { meter: meterFor(id) }); } },
          h('small', {}, id.startsWith('c') ? '6/8' : id.startsWith('x') ? '17/16' : ''), cellBlock(id))))]));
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
      button('', () => setTheme(theme() === 'dark' ? 'light' : 'dark'), 'theme', { 'aria-label': t('theme'), title: t('theme') }),
      h('a', { href: '#account', class: 'account-link' }, t('account'))));
  const [page, arg] = location.hash.slice(1).split('/');
  document.body.classList.toggle('in-battle', page === 'battle' && Boolean(STAGES[arg - 1]));
  if (['say', 'match', 'build', 'tap'].includes(page)) cleanup = practice(root, page);
  else if (page === 'battle' && STAGES[arg - 1]) cleanup = battle(root, Number(arg));
  else if (page === 'chart') cleanup = chart();
  else if (page === 'host') hostSetup(root);
  else if (page === 'join') joinSetup(root, arg);
  else if (page === 'game') cleanup = game(root);
  else if (page === 'account') cleanup = accountPage(root);
  else if (page === 'shop') cleanup = shopPage(root);
  else galaxy(root);
}

addEventListener('hashchange', () => { render(); scrollTo(0, 0); });

async function boot() {
  let scope = 'guest';
  let authResolved = false;
  try {
    const response = await fetch('/api/auth/me', { credentials: 'same-origin' });
    if (response.ok) {
      const payload = await response.json();
      scope = payload.user?.id ? `account:${payload.user.id}` : 'guest';
      authResolved = true;
    }
  } catch { /* Keep guest mode available while offline. */ }
  if (authResolved) store.migrateLegacyProfile(scope);
  store.setProfileScope(scope);
  render();
}
boot();
