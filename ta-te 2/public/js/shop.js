import { t, lang, store } from './i18n.js?v=21';
import { h, button } from './ui.js';

const ITEMS = [
  { id: 'cup_mint', type: 'color', cost: 80, name: ['Mint', 'נענע'], description: ['Fresh mint green.', 'ירוק נענע רענן.'] },
  { id: 'cup_lavender', type: 'color', cost: 120, name: ['Lavender', 'לבנדר'], description: ['Soft violet glaze.', 'זיגוג סגלגל ועדין.'] },
  { id: 'cup_solar', type: 'color', cost: 150, name: ['Solar', 'שמש'], description: ['Golden orange glaze.', 'זיגוג כתום-זהוב.'] },
  { id: 'cup_ocean', type: 'color', cost: 180, name: ['Ocean', 'אוקיינוס'], description: ['Deep ocean blue.', 'כחול אוקיינוס עמוק.'] },
  { id: 'cup_rose', type: 'color', cost: 110, name: ['Rose', 'ורד'], description: ['Warm rose pink.', 'ורוד ורדים חמים.'] },
  { id: 'cup_sky', type: 'color', cost: 110, name: ['Sky', 'שמיים'], description: ['Clear sky blue.', 'כחול שמיים בהיר.'] },
  { id: 'cup_peach', type: 'color', cost: 110, name: ['Peach', 'אפרסק'], description: ['Soft peach glaze.', 'זיגוג אפרסק עדין.'] },
  { id: 'cup_plum', type: 'color', cost: 140, name: ['Plum', 'שזיף'], description: ['Rich plum purple.', 'סגול שזיף עשיר.'] },
  { id: 'cup_berry', type: 'color', cost: 140, name: ['Berry', 'פירות יער'], description: ['Bright berry glaze.', 'זיגוג פירות יער.'] },
  { id: 'cup_sage', type: 'color', cost: 140, name: ['Sage', 'מרווה'], description: ['Muted sage green.', 'ירוק מרווה רגוע.'] },
  { id: 'cup_cream', type: 'color', cost: 160, name: ['Vanilla cream', 'קרם וניל'], description: ['Warm creamy ivory.', 'שנהב חמים וקרמי.'] },
  { id: 'cup_midnight', type: 'color', cost: 180, name: ['Midnight', 'חצות'], description: ['Deep midnight blue.', 'כחול חצות עמוק.'] },
  { id: 'acc_star', type: 'accessory', cost: 90, icon: '✦', name: ['Star pin', 'סיכת כוכב'], description: ['A little celestial star.', 'כוכב שמימי קטן.'] },
  { id: 'acc_bow', type: 'accessory', cost: 100, icon: '🎀', name: ['Ribbon bow', 'סרט קישוט'], description: ['A neat little bow.', 'סרט קטן ומסודר.'] },
  { id: 'acc_leaf', type: 'accessory', cost: 110, icon: '❧', name: ['Tea leaf', 'עלה תה'], description: ['A fresh tea-leaf charm.', 'תליון עלה תה רענן.'] },
  { id: 'acc_crown', type: 'accessory', cost: 220, icon: '♛', name: ['Tiny crown', 'כתר קטן'], description: ['A royal touch for your cup.', 'נגיעה מלכותית לספל.'] },
  { id: 'acc_glasses', type: 'accessory', cost: 150, icon: '◉', name: ['Round glasses', 'משקפיים עגולים'], description: ['A scholarly little look.', 'מראה מלומד וחמוד.'] },
  { id: 'acc_flower', type: 'accessory', cost: 130, icon: '✿', name: ['Flower', 'פרח'], description: ['A cheerful flower charm.', 'קישוט פרחוני ועליז.'] },
  { id: 'acc_halo', type: 'accessory', cost: 190, icon: '☼', name: ['Starlight halo', 'הילה זוהרת'], description: ['A soft ring of starlight.', 'טבעת אור כוכבים עדינה.'] },
  { id: 'acc_satellite', type: 'accessory', cost: 170, icon: '✧', name: ['Mini satellite', 'לוויין קטן'], description: ['A tiny orbiting companion.', 'בן לוויה זעיר במסלול.'] },
];
const getLocal = (key, fallback) => { try { return JSON.parse(store.get(key) || JSON.stringify(fallback)); } catch { return fallback; } };
async function api(path, data) {
  const response = await fetch(path, { method: data ? 'POST' : 'GET', headers: data ? { 'Content-Type': 'application/json' } : {}, credentials: 'same-origin', body: data ? JSON.stringify(data) : undefined });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || 'request_failed');
  return payload;
}
export function shopPage(root) {
  let account = false, balance = Number(store.get('rp') || 0), owned = getLocal('ownedItems', []);
  let selectedColor = store.get('cupSkin') || 'default', selectedAccessory = store.get('cupAccessory') || 'none';
  let message = '', busy = false;
  const persist = () => {
    store.set('ownedItems', JSON.stringify(owned)); store.set('cupSkin', selectedColor); store.set('cupAccessory', selectedAccessory); store.set('rp', balance);
  };
  const render = () => {
    const card = (item) => {
      const has = owned.includes(item.id);
      const equipped = item.type === 'color' ? selectedColor === item.id : selectedAccessory === item.id;
      const preview = item.type === 'color'
        ? h('div', { class: 'skin-preview ' + item.id }, h('span', {}, 'Ta-Te'))
        : h('div', { class: 'skin-preview accessory-preview' }, h('span', {}, item.icon));
      const action = has
        ? button(t(equipped ? 'equipped' : 'equip'), async () => {
            if (busy || equipped) return;
            busy = true;
            try {
              if (account) await api('/api/shop/equip', { item: item.id });
              if (item.type === 'color') selectedColor = item.id; else selectedAccessory = item.id;
              persist(); message = t('itemEquipped');
            } catch { message = t('shopError'); }
            busy = false; render();
          }, equipped ? 'chip on' : 'primary')
        : button(t('buy'), async () => {
            if (busy) return;
            busy = true;
            try {
              if (account) {
                const data = await api('/api/shop/buy', { item: item.id });
                balance = data.rhythmPoints; owned = data.ownedItems;
              } else {
                if (balance < item.cost) throw new Error('not_enough_points');
                balance -= item.cost; owned = [...owned, item.id];
              }
              persist(); message = t('itemPurchased');
            } catch (error) { message = error.message === 'not_enough_points' ? t('notEnoughPoints') : t('shopError'); }
            busy = false; render();
          }, 'primary');
      return h('article', { class: 'shop-item' }, preview,
        h('h2', {}, item.name[lang === 'he' ? 1 : 0]),
        h('p', {}, item.description[lang === 'he' ? 1 : 0]),
        h('strong', { class: 'shop-price' }, item.cost + ' ' + t('rhythmPoints')), action);
    };
    const colors = ITEMS.filter((item) => item.type === 'color');
    const accessories = ITEMS.filter((item) => item.type === 'accessory');
    root.replaceChildren(h('h1', {}, t('shopTitle')),
      h('p', { class: 'shop-intro' }, t('shopIntro')),
      h('div', { class: 'shop-balance' }, h('span', {}, t('rhythmPoints')), h('strong', {}, String(balance))),
      h('h2', { class: 'shop-section-title' }, t('cupColors')),
      h('div', { class: 'shop-grid' }, colors.map(card)),
      h('h2', { class: 'shop-section-title' }, t('cupAccessories')),
      h('div', { class: 'shop-grid' }, accessories.map(card)),
      h('div', { class: 'shop-current' }, t('equipped') + ': ' + (ITEMS.find((x) => x.id === selectedColor)?.name[lang === 'he' ? 1 : 0] || t('defaultCup')) + ' · ' + (ITEMS.find((x) => x.id === selectedAccessory)?.name[lang === 'he' ? 1 : 0] || t('noAccessory'))),
      h('p', { class: 'account-message', 'aria-live': 'polite' }, message),
      !account ? h('p', { class: 'account-help' }, t('guestShopNote')) : null,
      h('a', { class: 'btn quiet', href: '#account' }, t('account')));
  };
  root.replaceChildren(h('p', {}, t('pleaseWait')));
  api('/api/auth/me').then(async (me) => {
    account = Boolean(me.user);
    if (account) {
      const shop = await api('/api/shop');
      balance = shop.rhythmPoints; owned = shop.ownedItems; selectedColor = shop.selectedColor || shop.selectedItem || 'default'; selectedAccessory = shop.selectedAccessory || 'none';
      persist();
    }
    render();
  }).catch(() => render());
  return () => {};
}
