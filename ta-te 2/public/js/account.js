import { t, lang, store } from './i18n.js?v=20';
import { h, button } from './ui.js';
import { teaName } from './galaxy.js?v=20';

const ACHIEVEMENTS = {
  first_harvest: ['First Harvest', 'הקטיף הראשון'],
  five_planets: ['Five Worlds', 'חמישה עולמות'],
  first_galaxy: ['First Galaxy', 'הגלקסיה הראשונה'],
  second_galaxy: ['Beyond the First', 'מעבר לגלקסיה הראשונה'],
  third_galaxy: ['Deep Space', 'חלל עמוק'],
  fourth_galaxy: ['Far Traveller', 'נוסע רחוק'],
  all_planets: ['Tea Empire', 'אימפריית התה'],
  five_teas: ['Tea Taster', 'טועם תה'],
  fifteen_teas: ['Tea Collector', 'אספן תה'],
  all_teas: ['The Grand Tea Chest', 'תיבת התה הגדולה'],
  ten_stars: ['Constellation', 'מערך כוכבים'],
  thirty_stars: ['Star Scholar', 'חוקר הכוכבים'],
  perfect_harvest: ['Perfect Harvest', 'קטיף מושלם'],
  perfect_ten: ['Ten Perfect Worlds', 'עשרה עולמות מושלמים'],
};

async function request(path, data) {
  const response = await fetch(path, {
    method: data ? 'POST' : 'GET',
    headers: data ? { 'Content-Type': 'application/json' } : {},
    credentials: 'same-origin',
    body: data ? JSON.stringify(data) : undefined,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || 'request_failed');
  return payload;
}

function syncLocal(progress) {
  if (!progress) return;
  store.set('rp', progress.rhythmPoints);
  store.set('unlockedStage', progress.unlockedStage);
  store.set('cupSkin', progress.settings?.selectedColor || progress.settings?.selectedItem || 'default');
  store.set('cupAccessory', progress.settings?.selectedAccessory || 'none');
  store.set('ownedItems', JSON.stringify(progress.settings?.ownedItems || []));
  progress.planets.forEach((planet) => store.set(`won${planet.stage}`, Math.max(Number(store.get(`won${planet.stage}`) || 0), planet.stars)));
  progress.teas.forEach((id) => store.set(`tea${id}`, '1'));
}

async function importGuestProgress(userId) {
  const marker = `guestImported:${userId}`;
  if (store.get(marker) === '1') return;
  const planets = Array.from({ length: 30 }, (_, i) => ({ stage: i + 1, stars: Number(store.get(`won${i + 1}`) || 0) }))
    .filter((planet) => planet.stars > 0);
  if (planets.length) {
    const imported = await request('/api/progress/import', { planets });
    syncLocal(imported.progress);
  }
  store.set(marker, '1');
}

function errorText(error) {
  const messages = {
    username_invalid: 'Use 3–20 letters, numbers, underscores or hyphens for your username.',
    password_invalid: 'Your password must be between 10 and 128 characters.',
    email_invalid: 'That email address does not look valid.',
    account_exists: 'That username or email is already in use.',
    credentials_invalid: 'The username or password is incorrect.',
    rate_limited: 'Too many attempts. Please wait 15 minutes before trying again.',
    request_failed: 'The request could not be completed. Please try again.',
    registration_unavailable: 'The account could not be created on the server. Your entries have been kept; please try again shortly.',
    too_large: 'The submitted information is too long. Please shorten it and try again.',
    origin_not_allowed: 'The request was blocked by the site security check. Refresh the page and try again.',
  };
  return messages[error.message] || messages.request_failed;
}

export function accountPage(root) {
  let mode = 'login';
  let user = null;
  let progress = null;
  let busy = false;
  let message = '';
  let formValues = { username: '', email: '', identifier: '', password: '' };

  const render = () => {
    const title = h('h1', {}, t('account'));
    const status = h('p', { class: 'account-message', 'aria-live': 'polite' }, message);
    if (!user) {
      const username = h('input', { name: 'username', required: true, minlength: '3', maxlength: '20', autocomplete: 'username', placeholder: t('username'), value: formValues.username });
      const email = h('input', { name: 'email', type: 'email', maxlength: '254', autocomplete: 'email', placeholder: t('emailOptional'), value: formValues.email });
      const password = h('input', { name: 'password', type: 'password', required: true, minlength: '10', maxlength: '128', autocomplete: mode === 'register' ? 'new-password' : 'current-password', placeholder: t('password'), value: formValues.password });
      const identifier = h('input', { name: 'identifier', required: true, autocomplete: 'username', placeholder: t('usernameOrVerifiedEmail'), value: formValues.identifier });
      const form = h('form', { class: 'account-form', onsubmit: async (event) => {
        event.preventDefault();
        if (busy) return;
        busy = true;
        message = '';
        const data = new FormData(form);
        formValues = { username: String(data.get('username') || ''), email: String(data.get('email') || ''), identifier: String(data.get('identifier') || ''), password: String(data.get('password') || '') };
        try {
          const payload = mode === 'register'
            ? await request('/api/auth/register', { username: data.get('username'), email: data.get('email'), password: data.get('password') })
            : await request('/api/auth/login', { identifier: data.get('identifier'), password: data.get('password') });
          user = payload.user;
          progress = payload.progress;
          formValues = { username: '', email: '', identifier: '', password: '' };
          message = t('accountSignedIn');
          // The account and session already exist at this point. A guest-progress
          // import failure must never make registration look as though it failed.
          try {
            await importGuestProgress(user.id);
            progress = await request('/api/progress');
            syncLocal(progress);
          } catch (syncError) {
            console.warn('Account created, but guest progress could not be imported:', syncError);
          }
        } catch (error) {
          message = errorText(error);
        } finally {
          busy = false;
          render();
        }
      } },
        mode === 'register'
          ? h('label', {}, t('username'), username)
          : h('label', {}, t('usernameOrVerifiedEmail'), identifier),
        mode === 'register' ? h('label', {}, t('emailOptional'), email) : null,
        h('label', {}, t('password'), password),
        h('p', { class: 'account-help' }, mode === 'register' ? t('accountPasswordHelp') : t('accountEmailLoginHelp')),
        button(busy ? t('pleaseWait') : t(mode === 'register' ? 'createAccount' : 'signIn'), () => {}, 'primary', { type: 'submit', disabled: busy }));
      root.replaceChildren(title, h('section', { class: 'panel account-panel' },
        h('div', { class: 'account-tabs' },
          button(t('signIn'), () => { mode = 'login'; message = ''; render(); }, mode === 'login' ? 'chip on' : 'chip'),
          button(t('createAccount'), () => { mode = 'register'; message = ''; render(); }, mode === 'register' ? 'chip on' : 'chip')),
        form, status,
        h('p', { class: 'account-help' }, t('accountEmailLimit'))));
      return;
    }

    const teaItems = (progress?.teas || []).map((id) => h('li', {}, teaName(id)));
    const achievements = (progress?.achievements || []).map((item) => {
      const name = ACHIEVEMENTS[item.id];
      return h('li', {}, name ? name[lang === 'he' ? 1 : 0] : item.id.replaceAll('_', ' '));
    });
    root.replaceChildren(title, h('section', { class: 'panel account-panel' },
      h('div', { class: 'account-heading' }, h('div', {}, h('h2', {}, user.username), h('p', {}, user.email || t('usernameOnlyAccount'))),
        button(t('signOut'), async () => {
          await request('/api/auth/logout', {});
          user = null; progress = null; message = t('accountSignedOut'); render();
        }, 'quiet')),
      h('div', { class: 'account-stats' },
        h('div', {}, h('strong', {}, String(progress?.rhythmPoints || 0)), h('span', {}, t('rhythmPoints'))),
        h('div', {}, h('strong', {}, String((progress?.planets || []).reduce((n, p) => n + p.stars, 0))), h('span', {}, t('starsTotal'))),
        h('div', {}, h('strong', {}, String(progress?.teas?.length || 0)), h('span', {}, t('teaHarvests')))),
      h('h3', {}, t('teaCollection')), teaItems.length ? h('ul', { class: 'tea-list' }, teaItems) : h('p', {}, t('noTeaYet')),
      h('h3', {}, t('achievements')), achievements.length ? h('ul', { class: 'achievement-list' }, achievements) : h('p', {}, t('noAchievementsYet')),
      status));
  };

  root.replaceChildren(h('p', {}, t('pleaseWait')));
  request('/api/auth/me').then((payload) => {
    user = payload.user;
    progress = payload.progress || null;
    if (progress) syncLocal(progress);
    render();
  }).catch(() => { message = t('accountOffline'); render(); });
  return () => {};
}
