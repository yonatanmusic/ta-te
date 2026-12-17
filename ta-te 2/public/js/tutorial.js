// First-visit tutorial. Shows once, reopenable from the floating ? button.
import { t, store } from './i18n.js?v=23';
import { h } from './ui.js';

const STEPS = 4;

export function tutorial(root, force = false) {
  if (!force && store.get('tutorial') === 'done') return;
  let step = 0;
  const previousFocus = document.activeElement;

  const dots = h('div', { class: 'tut-dots' },
    Array.from({ length: STEPS }, (_, i) => h('i', { 'aria-hidden': 'true' })));
  const body = h('div');
  const title = h('h2', { id: 'tutorial-title' }, t('tutTitle'));
  const back = h('button', { type: 'button', class: 'btn quiet', onclick: () => { step = Math.max(0, step - 1); render(); } }, t('tutBack'));
  const skip = h('button', { type: 'button', class: 'btn quiet', onclick: close }, t('tutSkip'));
  const next = h('button', { type: 'button', class: 'btn primary', onclick: () => { step < STEPS - 1 ? (step += 1, render()) : close(); } });

  const dialog = h('div', { class: 'tut-card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'tutorial-title', tabindex: '-1' },
    title, body, dots,
    h('div', { class: 'tut-actions' }, skip, h('span', {}, back, next)));
  const overlay = h('div', { class: 'tut-backdrop' }, dialog);

  const onKey = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    if (e.key !== 'Tab') return;
    const focusable = [...dialog.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
      .filter((el) => !el.hidden && el.getAttribute('aria-hidden') !== 'true');
    if (!focusable.length) {
      e.preventDefault();
      dialog.focus();
      return;
    }
    const first = focusable[0], last = focusable.at(-1);
    if (e.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
      e.preventDefault();
      first.focus();
    }
  };
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  addEventListener('keydown', onKey);

  function render() {
    body.replaceChildren(h('p', {}, t(`tut${step + 1}B`)));
    dots.querySelectorAll('i').forEach((d, i) => d.classList.toggle('on', i <= step));
    back.hidden = step === 0;
    next.textContent = step === STEPS - 1 ? t('tutDone') : t('tutNext');
  }

  function close() {
    store.set('tutorial', 'done');
    removeEventListener('keydown', onKey);
    overlay.remove();
    if (previousFocus && previousFocus !== document.body && previousFocus.isConnected) previousFocus.focus();
  }

  render();
  root.append(overlay);
  next.focus();
}

// Small floating ? button so the tutorial can be reopened at any time.
export function helpButton(root) {
  return h('button', { type: 'button', class: 'btn tut-help', 'aria-label': t('tutTitle'), title: t('tutTitle'),
    onclick: () => tutorial(root, true) }, '?');
}
