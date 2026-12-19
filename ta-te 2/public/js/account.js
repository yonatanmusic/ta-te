import { t, lang, store } from './i18n.js?v=24';
import { h, button, notifyError } from './ui.js?v=2';
import { teaName } from './galaxy.js?v=20';
import { pushSettingsPanel } from './push.js';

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
  for (const key of ['name', 'level', 'meter', 'bars', 'bpm', 'lag', 'tutorial', 'openAll']) {
    if (Object.prototype.hasOwnProperty.call(progress.settings || {}, key)) store.set(key, progress.settings[key]);
    else if (store.get(key) !== null) store.set(key, store.get(key));
  }
}

function guestSnapshot() {
  let ownedItems = [];
  try {
    const parsed = JSON.parse(store.get('ownedItems') || '[]');
    ownedItems = Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string') : [];
  } catch { ownedItems = []; }
  const points = Number(store.get('rp') || 0);
  return {
    planets: Array.from({ length: 30 }, (_, i) => ({ stage: i + 1, stars: Number(store.get(`won${i + 1}`) || 0) }))
      .filter((planet) => Number.isInteger(planet.stars) && planet.stars >= 1 && planet.stars <= 3),
    rhythmPoints: Number.isFinite(points) ? Math.max(0, Math.min(1000000, Math.floor(points))) : 0,
    ownedItems,
    selectedColor: store.get('cupSkin') || 'default',
    selectedAccessory: store.get('cupAccessory') || 'none',
  };
}

function passwordField(label, input) {
  const toggle = button('👁', () => {
    const visible = input.type === 'password';
    input.type = visible ? 'text' : 'password';
    toggle.setAttribute('aria-label', t(visible ? 'hidePassword' : 'showPassword'));
    toggle.setAttribute('aria-pressed', String(visible));
    toggle.title = t(visible ? 'hidePassword' : 'showPassword');
  }, 'password-toggle', { 'aria-label': t('showPassword'), 'aria-pressed': 'false', title: t('showPassword') });
  return h('label', {}, label, h('span', { class: 'password-field' }, input, toggle));
}

function errorText(error) {
  const messages = {
    username_invalid: 'accountUsernameInvalid',
    legal_acceptance_required: 'accountLegalAcceptanceRequired',
    password_invalid: 'accountPasswordInvalid',
    email_invalid: 'accountEmailInvalid',
    account_exists: 'accountExists',
    credentials_invalid: 'accountCredentialsInvalid',
    rate_limited: 'accountRateLimited',
    registration_unavailable: 'accountRegistrationUnavailable',
    username_taken: 'accountUsernameTaken',
    too_large: 'accountRequestTooLarge',
    origin_not_allowed: 'accountOriginBlocked',
    email_service_unavailable: 'accountEmailServiceUnavailable',
    email_rate_limited: 'accountEmailRateLimited',
    email_delivery_failed: 'accountEmailDeliveryFailed',
    recovery_invalid: 'accountResetInvalid',
    verification_invalid: 'accountVerificationInvalid',
  };
  notifyError(t(messages[error.message] || 'accountRequestFailed'));
  return '';
}

export function accountPage(root) {
  let mode = 'login';
  let user = null;
  let progress = null;
  let busy = false;
  let educationPending = 0;
  let message = '';
  let formValues = { username: '', email: '', identifier: '', password: '' };
  const query = new URLSearchParams(location.search);
  let resetToken = query.get('reset') || '';
  let verifyToken = query.get('verify') || '';
  let verificationComplete = false;
  let verificationStarted = false;
  let disposed = false;
  let refreshInFlight = false;
  let verificationChannel = null;
  if(query.get('verified')==='1') message=t('accountEmailVerified');
  else if(query.get('verification')==='invalid') { message=t('accountVerificationInvalid'); notifyError(message); }

  const render = () => {
    const title = h('h1', {}, t('account'));
    const status = h('p', { class: 'account-message', 'aria-live': 'polite' }, message);

    if (verifyToken || verificationComplete) {
      const returnToAccount = verificationComplete
        ? h('a', { href: '/#account', class: 'btn quiet' }, t('account'))
        : null;
      root.replaceChildren(title, h('section', { class: 'panel account-panel' },
        h('h2', {}, t('accountVerifyEmail')),
        status,
        returnToAccount));
      if (verifyToken && !verificationStarted) {
        verificationStarted = true;
        busy = true;
        message = t('pleaseWait');
        status.textContent = message;
        request('/api/auth/verify-email', { token: verifyToken }).then(() => {
          verifyToken = '';
          verificationComplete = true;
          if (user) user.emailVerified = true;
          message = t('accountEmailVerified');
          const cleanUrl = new URL(location.href);
          cleanUrl.searchParams.delete('verify');
          history.replaceState({}, '', cleanUrl.pathname + cleanUrl.hash);
          try {
            const channel = new BroadcastChannel('ta-te-account');
            channel.postMessage({ type: 'email-verified' });
            channel.close();
          } catch { /* BroadcastChannel is not available in every browser. */ }
          try {
            localStorage.setItem('ta-te:email-verified', Date.now() + ':' + crypto.randomUUID());
          } catch { /* Storage may be unavailable in private browsing. */ }
        }).catch(error => {
          verifyToken = '';
          const cleanUrl = new URL(location.href);
          cleanUrl.searchParams.delete('verify');
          history.replaceState({}, '', cleanUrl.pathname + cleanUrl.hash);
          message = errorText(error);
        }).finally(() => {
          busy = false;
          render();
        });
      }
      return;
    }
    if (resetToken) {
      const newPassword=h('input',{name:'password',type:'password',required:true,minlength:'10',maxlength:'128',autocomplete:'new-password',placeholder:t('password')});
      const resetForm=h('form',{class:'account-form',onsubmit:async event=>{
        event.preventDefault();if(busy)return;busy=true;
        try{
          await request('/api/auth/password-reset/complete',{token:resetToken,password:new FormData(resetForm).get('password')});
          resetToken='';const cleanUrl=new URL(location.href);cleanUrl.searchParams.delete('reset');history.replaceState({},'',cleanUrl.pathname+cleanUrl.hash);
          user=null;progress=null;store.setProfileScope('guest');mode='login';message=t('accountResetComplete');
        }catch(error){message=errorText(error);}
        finally{busy=false;render();}
      }},passwordField(t('password'),newPassword),button(busy?t('pleaseWait'):t('accountResetPassword'),()=>{},'primary',{type:'submit',disabled:busy}));
      root.replaceChildren(title,h('section',{class:'panel account-panel'},h('h2',{},t('accountResetPassword')),resetForm,status));
      return;
    }
    if (!user && mode==='forgot') {
      const email=h('input',{name:'email',type:'email',required:true,maxlength:'254',autocomplete:'email',placeholder:t('email')});
      const resetRequestForm=h('form',{class:'account-form',onsubmit:async event=>{
        event.preventDefault();if(busy)return;busy=true;
        try{await request('/api/auth/password-reset/request',{email:new FormData(resetRequestForm).get('email')});message=t('accountResetRequestSent');}
        catch(error){message=errorText(error);}
        finally{busy=false;render();}
      }},h('p',{class:'account-help'},t('accountResetRequest')),h('p',{class:'account-help'},t('accountForgotPasswordEmailHelp')),h('label',{},t('email'),email),button(busy?t('pleaseWait'):t('accountResetPassword'),()=>{},'primary',{type:'submit',disabled:busy}));
      root.replaceChildren(title,h('section',{class:'panel account-panel'},h('h2',{},t('accountResetPassword')),resetRequestForm,button(t('accountBackToSignIn'),()=>{mode='login';message='';render();},'quiet'),status));
      return;
    }
    if (!user) {
      const username = h('input', { name: 'username', required: true, minlength: '3', maxlength: '20', autocomplete: 'username', placeholder: t('username'), value: formValues.username });
      const email = h('input', { name: 'email', type: 'email', maxlength: '254', autocomplete: 'email', placeholder: t('emailOptional'), value: formValues.email });
      const guestImport = h('label', { class: 'guest-import-option' }, h('input', { type: 'checkbox', name: 'importGuestProgress' }), h('span', {}, t('guestImportLabel')));
      const legalConsents = mode === 'register' ? [
        h('label', { class: 'legal-consent-option' }, h('input', { type: 'checkbox', name: 'termsAccepted', required: true }), h('span', {}, t('accountTermsBefore'), h('a', { class: 'legal-consent-link', href: '/terms.html', target: '_blank', rel: 'noopener' }, t('accountTermsLink')))),
        h('label', { class: 'legal-consent-option' }, h('input', { type: 'checkbox', name: 'privacyAcknowledged', required: true }), h('span', {}, t('accountPrivacyBefore'), h('a', { class: 'legal-consent-link', href: '/privacy.html', target: '_blank', rel: 'noopener' }, t('accountPrivacyLink')))),
        h('label', { class: 'legal-consent-option' }, h('input', { type: 'checkbox', name: 'agePermissionConfirmed', required: true }), h('span', {}, t('accountGuardianConsent'))),
      ] : null;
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
          const importingGuest = mode === 'register' && data.get('importGuestProgress') === 'on';
          const guestScope = store.getProfileScope();
          const payload = mode === 'register'
            ? await request('/api/auth/register', {
                username: data.get('username'),
                email: data.get('email'),
                password: data.get('password'),
                termsAccepted: data.get('termsAccepted') === 'on',
                privacyAcknowledged: data.get('privacyAcknowledged') === 'on',
                agePermissionConfirmed: data.get('agePermissionConfirmed') === 'on',
                guestProgress: importingGuest ? guestSnapshot() : undefined,
              })
            : await request('/api/auth/login', { identifier: data.get('identifier'), password: data.get('password') });
          user = payload.user;
          progress = payload.progress;
          store.setProfileScope(`account:${user.id}`);
          if (importingGuest) store.clearProfileScope(guestScope);
          syncLocal(progress);
          formValues = { username: '', email: '', identifier: '', password: '' };
          message = mode==='register'&&payload.user.email
            ? (payload.emailVerificationSent?t('accountVerificationSent'):payload.emailServiceConfigured?t('accountVerificationDeliveryFailed'):t('accountVerificationUnavailable'))
            : t('accountSignedIn');
          if (mode==='register' && payload.user.email && !payload.emailVerificationSent) notifyError(message);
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
        mode === 'register' ? h('p',{class:'account-help'},t('accountCheckSpam')) : null,
        passwordField(t('password'), password),
        h('p', { class: 'account-help' }, mode === 'register' ? t('accountPasswordHelp') : t('accountEmailLoginHelp')),
        mode === 'register' ? guestImport : null,
        ...(legalConsents || []),
        button(busy ? t('pleaseWait') : t(mode === 'register' ? 'createAccount' : 'signIn'), () => {}, 'primary', { type: 'submit', disabled: busy }));
      root.replaceChildren(title, h('section', { class: 'panel account-panel' },
        h('div', { class: 'account-tabs' },
          button(t('signIn'), () => { mode = 'login'; message = ''; render(); }, mode === 'login' ? 'chip on' : 'chip'),
          button(t('createAccount'), () => { mode = 'register'; message = ''; render(); }, mode === 'register' ? 'chip on' : 'chip')),
        form,
        mode==='login'?button(t('accountForgotPassword'),()=>{mode='forgot';message='';render();},'quiet'):null,
        status,
        h('p', { class: 'account-help' }, t('accountEmailLimit'))));
      return;
    }

    const verificationAction = user.email&&!user.emailVerified
      ? h('div',{class:'account-verification'},
          h('p',{class:'account-help'},t('accountVerificationPending')),
          h('p',{class:'account-help'},t('accountCheckSpam')),
          h('div',{class:'account-verification-actions'},
            button(busy?t('pleaseWait'):t('accountResendVerification'),async()=>{
              if(busy)return;busy=true;
              try{await request('/api/auth/email/verification',{});message=t('accountVerificationSent');}
              catch(error){message=errorText(error);}
              finally{busy=false;render();}
            },'primary'),
            h('a',{href:'https://mail.google.com/',target:'_blank',rel:'noopener noreferrer',class:'btn quiet'},t('openGmail')))
        )
      : null;
    const emailInput = h('input', { name: 'email', type: 'email', required: true, maxlength: '254', autocomplete: 'email', value: user.email || '' });
    const emailPasswordInput = h('input', { name: 'currentPassword', type: 'password', required: true, maxlength: '128', autocomplete: 'current-password' });
    const emailForm = h('form', { class: 'account-form', onsubmit: async (event) => {
      event.preventDefault(); if (busy) return;
      const formData = new FormData(emailForm);
      const email = String(formData.get('email') || '').trim();
      const password = String(formData.get('currentPassword') || '');
      busy = true;
      try {
        const changed = await request('/api/auth/email/update', { email, password });
        user = changed.user || { ...user, email, emailVerified: false };
        message = changed.verificationSent ? t('accountVerificationSent') : t('accountEmailAddedNoDelivery');
      } catch (error) { message = errorText(error); }
      finally { busy = false; render(); }
    } }, h('label', {}, t('email'), emailInput),
      h('label', {}, t('password'), emailPasswordInput),
      button(busy ? t('pleaseWait') : t('accountSaveEmail'), () => {}, 'primary', { type: 'submit', disabled: busy }));
    const passwordResetButton = button(busy ? t('pleaseWait') : t('accountChangePasswordByEmail'), async () => {
      if (busy) return;
      if (!user.email || !user.emailVerified) { message = t('accountVerifyEmailForReset'); notifyError(message); render(); return; }
      busy = true;
      try {
        await request('/api/auth/password-reset/request', { email: user.email });
        message = t('accountResetRequestSent');
      } catch (error) { message = errorText(error); }
      finally { busy = false; render(); }
    }, 'quiet');
    const teaItems = (progress?.teas || []).map((id) => h('li', {}, teaName(id)));
    const achievements = (progress?.achievements || []).map((item) => {
      const name = ACHIEVEMENTS[item.id];
      return h('li', {}, name ? name[lang === 'he' ? 1 : 0] : item.id.replaceAll('_', ' '));
    });
    const displayName = String(progress?.settings?.name || '').trim() || user.username;
    const displayNameInput = h('input', { name: 'displayName', maxlength: '30', value: displayName, autocomplete: 'nickname' });
    const displayNameForm = h('form', { class: 'account-form', onsubmit: async (event) => {
      event.preventDefault();
      if (busy) return;
      const name = String(new FormData(displayNameForm).get('displayName') || '').trim();
      if (name.length > 30) { message = t('accountDisplayNameInvalid'); notifyError(message); render(); return; }
      busy = true;
      try {
        await request('/api/profile/settings', { settings: { name } });
        progress.settings = { ...(progress.settings || {}), name };
        store.set('name', name);
        message = t('accountDisplayNameSaved');
      } catch (error) { message = errorText(error); }
      finally { busy = false; render(); }
    } }, h('label', {}, t('displayName'), displayNameInput),
      button(busy ? t('pleaseWait') : t('saveChanges'), () => {}, 'primary', { type: 'submit', disabled: busy }));

    const usernameInput = h('input', { name: 'newUsername', required: true, minlength: '3', maxlength: '20', value: user.username, autocomplete: 'username' });
    const passwordInput = h('input', { name: 'confirmPassword', type: 'password', required: true, minlength: '10', maxlength: '128', autocomplete: 'current-password' });
    const usernameForm = h('form', { class: 'account-form', onsubmit: async (event) => {
      event.preventDefault();
      if (busy) return;
      const data = new FormData(usernameForm);
      busy = true;
      try {
        const changed = await request('/api/profile/username', {
          username: data.get('newUsername'), password: data.get('confirmPassword'),
        });
        user.username = changed.username;
        message = t('accountUsernameSaved');
      } catch (error) { message = errorText(error); }
      finally { busy = false; render(); }
    } }, h('label', {}, t('username'), usernameInput),
      passwordField(t('confirmPassword'), passwordInput),
      button(busy ? t('pleaseWait') : t('changeUsername'), () => {}, 'primary', { type: 'submit', disabled: busy }));

    root.replaceChildren(title, h('section', { class: 'panel account-panel' },
      h('div', { class: 'account-heading' }, h('div', {}, h('h2', {}, displayName), h('p', {}, '@' + user.username)),
        h('a', { href: '/education.html', class: 'account-education-link' }, educationPending ? `Education dashboard · ${educationPending} pending` : 'Education dashboard'),
        button(t('signOut'), async () => {
          await request('/api/auth/logout', {});
          store.setProfileScope('guest');
          user = null; progress = null; message = t('accountSignedOut'); render();
        }, 'quiet')),
      verificationAction,
      pushSettingsPanel(),
      h('h3', {}, t('profileDetails')), displayNameForm, usernameForm, h('h3', {}, t('accountEmailSection')), emailForm, verificationAction, passwordResetButton,
      h('p',{class:'account-help account-legal-link'},h('a',{href:'/legal.html'},t('termsPrivacy'))),
      h('div', { class: 'account-stats' },
        h('div', {}, h('strong', {}, String(progress?.rhythmPoints || 0)), h('span', {}, t('rhythmPoints'))),
        h('div', {}, h('strong', {}, String((progress?.planets || []).reduce((n, p) => n + p.stars, 0))), h('span', {}, t('starsTotal'))),
        h('div', {}, h('strong', {}, String(progress?.teas?.length || 0)), h('span', {}, t('teaHarvests')))),
      h('h3', {}, t('teaCollection')), teaItems.length ? h('ul', { class: 'tea-list' }, teaItems) : h('p', {}, t('noTeaYet')),
      h('h3', {}, t('achievements')), achievements.length ? h('ul', { class: 'achievement-list' }, achievements) : h('p', {}, t('noAchievementsYet')),
      status));
  };

  const refreshAccount = async () => {
    if (disposed || refreshInFlight || document.visibilityState === 'hidden') return;
    refreshInFlight = true;
    try {
      const payload = await request('/api/auth/me');
      if (disposed) return;
      user = payload.user;
      progress = payload.progress || null;
      if (user?.id) {
        store.setProfileScope(`account:${user.id}`);
        if (progress) syncLocal(progress);
        if (user.emailVerified) message = t('accountEmailVerified');
      } else {
        store.setProfileScope('guest');
      }
      render();
    } catch { /* Keep the current account view if a background refresh fails. */ }
    finally { refreshInFlight = false; }
  };
  const onVerificationMessage = event => {
    if (event.data?.type === 'email-verified') refreshAccount();
  };
  const onStorage = event => {
    if (event.key === 'ta-te:email-verified') refreshAccount();
  };
  const onFocus = () => refreshAccount();
  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') refreshAccount();
  };
  try {
    if ('BroadcastChannel' in window) {
      verificationChannel = new BroadcastChannel('ta-te-account');
      verificationChannel.addEventListener('message', onVerificationMessage);
    }
  } catch { verificationChannel = null; }
  window.addEventListener('storage', onStorage);
  window.addEventListener('focus', onFocus);
  document.addEventListener('visibilitychange', onVisibilityChange);

  if (verifyToken) render();
  else root.replaceChildren(h('p', {}, t('pleaseWait')));
  request('/api/auth/me').then(async (payload) => {
    user = payload.user;
    if (user?.id) store.setProfileScope(`account:${user.id}`);
    progress = payload.progress || null;
    if (progress) syncLocal(progress);
    if (user?.id) {
      try { const education = await request('/api/education/me'); educationPending = Number(education.ownerPending || 0); }
      catch { educationPending = 0; }
    }
    render();
  }).catch(() => { message = t('accountOffline'); notifyError(message); render(); });
  return () => {
    disposed = true;
    verificationChannel?.close();
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('focus', onFocus);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}
