import { t, lang, store } from './i18n.js';
import { h, button } from './ui.js';

const ITEMS = [
  { id: 'cup_mint', cost: 80, name: ['Mint glaze', 'זיגוג נענע'], description: ['A cool green glaze for your teacup.', 'זיגוג ירוק ורענן לספל התה.'] },
  { id: 'cup_lavender', cost: 120, name: ['Lavender glaze', 'זיגוג לבנדר'], description: ['A soft violet finish.', 'גוון סגלגל ורך.'] },
  { id: 'cup_solar', cost: 150, name: ['Solar glaze', 'זיגוג שמש'], description: ['A warm golden-orange finish.', 'גוון כתום-זהוב וחמים.'] },
  { id: 'cup_ocean', cost: 180, name: ['Ocean glaze', 'זיגוג אוקיינוס'], description: ['A deep blue-green finish.', 'גוון כחול-ירקרק עמוק.'] },
];
const getLocal = (key, fallback) => { try { return JSON.parse(store.get(key) || JSON.stringify(fallback)); } catch { return fallback; } };

async function api(path, data) {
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

export function shopPage(root) {
  let account = false;
  let balance = Number(store.get('rp') || 0);
  let owned = getLocal('ownedItems', []);
  let selected = store.get('cupSkin') || 'default';
  let message = '';
  let busy = false;

  const render = () => {
    const cards = ITEMS.map((item) => {
      const has = owned.includes(item.id);
      const equipped = selected === item.id;
      const preview = h('div', { class: 'skin-preview ' + item.id }, h('span', {}, 'Ta-Te'));
      return h('article', { class: 'shop-item' }, preview,
        h('h2', {}, item.name[lang === 'he' ? 1 : 0]),
        h('p', {}, item.description[lang === 'he' ? 1 : 0]),
        h('strong', { class: 'shop-price' }, item.cost + ' ' + t('rhythmPoints')),
        has
          ? button(t(equipped ? 'equipped' : 'equip'), async () => {
              if (busy || equipped) return;
              busy = true;
              try {
                if (account) await api('/api/shop/equip', { item: item.id });
                selected = item.id; store.set('cupSkin', selected);
                message = t('itemEquipped');
              } catch { message = t('shopError'); }
              busy = false; render();
            }, equipped ? 'chip on' : 'primary')
          : button(t('buy'), async () => {
              if (busy) return;
              busy = true;
              try {
                if (account) {
                  const result = await api('/api/shop/buy', { item: item.id });
                  balance = result.rhythmPoints; owned = result.ownedItems; store.set('rp', balance); store.set('ownedItems', JSON.stringify(owned));
                } else {
                  if (balance < item.cost) throw new Error('not_enough_points');
                  balance -= item.cost; owned = [...owned, item.id];
                  store.set('rp', balance); store.set('ownedItems', JSON.stringify(owned));
                }
                message = t('itemPurchased');
              } catch (error) {
                message = error.message === 'not_enough_points' ? t('notEnoughPoints') : t('shopError');
              }
              busy = false; render();
            }, 'primary'));
    });
    root.replaceChildren(h('h1', {}, t('shopTitle')),
      h('p', { class: 'shop-intro' }, t('shopIntro')),
      h('div', { class: 'shop-balance' }, h('span', {}, t('rhythmPoints')), h('strong', {}, String(balance))),
      h('div', { class: 'shop-grid' }, cards),
      h('div', { class: 'shop-current' }, t('equipped') + ': ' + (ITEMS.find((item) => item.id === selected)?.name[lang === 'he' ? 1 : 0] || t('defaultCup'))),
      h('p', { class: 'account-message', 'aria-live': 'polite' }, message),
      !account ? h('p', { class: 'account-help' }, t('guestShopNote')) : null,
      h('a', { class: 'btn quiet', href: '#account' }, t('account')));
  };

  root.replaceChildren(h('p', {}, t('pleaseWait')));
  api('/api/auth/me').then(async (me) => {
    account = Boolean(me.user);
    if (account) {
      const shop = await api('/api/shop');
      balance = shop.rhythmPoints; owned = shop.ownedItems; selected = shop.selectedItem;
      store.set('rp', balance); store.set('ownedItems', JSON.stringify(owned)); store.set('cupSkin', selected);
    }
    render();
  }).catch(() => render());
  return () => {};
}
