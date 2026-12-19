import { t, lang, setLang, store } from './i18n.js?v=23';
import { h, button, cellBlock, cellName, notifyError } from './ui.js?v=2';
import { logo } from './logo.js';
import { CELLS, LEVELS } from './rhythm.js';
import { play } from './audio.js?v=25';
import { practice } from './practice.js?v=25';
import { battle } from './battle.js?v=20';
import { galaxy } from './galaxy.js?v=20';
import { accountPage } from './account.js?v=26';
import { shopPage } from './shop.js?v=20';
import { STAGES } from './battle-rules.js';
import { hostSetup, joinSetup, game } from './party.js';

const root = document.getElementById('main');
const header = document.getElementById('top');
let cleanup = null;
let profileSyncTimer = null;
let profileSyncPending = {};
let profileSyncScope = null;
let profileSyncInFlight = false;

function queueProfileSetting(event) {
  const { key, value, scope } = event.detail || {};
  if (!key || !/^account:[a-z0-9-]+$/i.test(scope || '') || scope !== store.getProfileScope()) return;
  if (profileSyncScope !== scope) profileSyncPending = {};
  profileSyncScope = scope;
  profileSyncPending[key] = value;
  clearTimeout(profileSyncTimer);
  profileSyncTimer = setTimeout(flushProfileSettings, 500);
}

async function flushProfileSettings() {
  if (profileSyncInFlight || !Object.keys(profileSyncPending).length || !/^account:[a-z0-9-]+$/i.test(store.getProfileScope())) return;
  const scope = store.getProfileScope();
  if (profileSyncScope !== scope) { profileSyncPending = {}; profileSyncScope = null; return; }
  const settings = profileSyncPending;
  profileSyncPending = {};
  profileSyncInFlight = true;
  try {
    const response = await fetch('/api/profile/settings', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ settings }),
    });
    if (!response.ok) throw new Error('profile_settings_sync_failed');
  } catch {
    if (scope === store.getProfileScope() && profileSyncScope === scope) profileSyncPending = { ...settings, ...profileSyncPending };
  } finally {
    profileSyncInFlight = false;
    if (Object.keys(profileSyncPending).length && profileSyncScope === store.getProfileScope()) {
      clearTimeout(profileSyncTimer);
      profileSyncTimer = setTimeout(flushProfileSettings, 1500);
    }
  }
}

addEventListener('ta-te:profile-setting', queueProfileSetting);
addEventListener('ta-te:profile-scope-changed', () => {
  clearTimeout(profileSyncTimer);
  profileSyncPending = {};
  profileSyncScope = null;
});
addEventListener('online', flushProfileSettings);

function applyProfileSettings(settings = {}) {
  for (const key of ['name', 'level', 'meter', 'bars', 'bpm', 'lag', 'tutorial', 'openAll']) {
    if (Object.prototype.hasOwnProperty.call(settings, key)) store.set(key, settings[key]);
    else if (store.get(key) !== null) store.set(key, store.get(key)); // Upload legacy settings from this device once.
  }
}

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
  if (page === 'assignment' && arg) {
    let cancelled = false;
    let stopPractice = null;
    root.replaceChildren(h('p', {}, 'Loading assigned rhythm…'));
    fetch('/api/assignments/' + encodeURIComponent(arg), { credentials: 'same-origin' })
      .then(async response => {
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || 'assignment_unavailable');
        return payload.assignment;
      })
      .then(assignment => { if (!cancelled) stopPractice = practice(root, 'say', assignment); })
      .catch(() => { if (!cancelled) { notifyError('Assignment unavailable. Check your class enrolment in Education.'); root.replaceChildren(h('h1', {}, 'Assignment unavailable'), h('p', {}, 'Open Education from your account and check that you are still enrolled in this class.'), h('a', { href: '/education.html' }, 'Back to Education')); } });
    cleanup = () => { cancelled = true; stopPractice?.(); };
  }
  else if (['say', 'match', 'build', 'tap'].includes(page)) cleanup = practice(root, page);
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
  let user = null;
  try {
    const response = await fetch('/api/auth/me', { credentials: 'same-origin' });
    if (response.ok) {
      const payload = await response.json();
      user = payload.user;
      scope = user?.id ? `account:${user.id}` : 'guest';
    }
  } catch { /* Keep guest mode available while offline. */ }
  store.migrateLegacyProfile('guest');
  store.setProfileScope(scope);
  if (user?.id) {
    try {
      const response = await fetch('/api/progress', { credentials: 'same-origin' });
      if (response.ok) {
        const progress = await response.json();
        for (let stage = 1; stage <= 30; stage++) {
          store.set(`won${stage}`, 0);
          store.set(`tea${stage}`, '0');
        }
        store.set('rp', progress.rhythmPoints);
        store.set('unlockedStage', progress.unlockedStage);
        store.set('cupSkin', progress.settings?.selectedColor || progress.settings?.selectedItem || 'default');
        store.set('cupAccessory', progress.settings?.selectedAccessory || 'none');
        store.set('ownedItems', JSON.stringify(progress.settings?.ownedItems || []));
        store.set('achievements', JSON.stringify((progress.achievements || []).map((item) => item.id)));
        progress.planets.forEach((planet) => store.set(`won${planet.stage}`, planet.stars));
        progress.teas.forEach((id) => store.set(`tea${id}`, '1'));
        applyProfileSettings(progress.settings || {});
      }
    } catch { /* The signed-in UI can retry its own account request. */ }
  }
  render();
}
boot();
