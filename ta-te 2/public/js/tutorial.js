// First-visit tutorial. Shows once, reopenable from the floating ? button.
import { t, store } from './i18n.js?v=20';
import { h } from './ui.js';

const STEPS = 4;

export function tutorial(root, force = false) {
  if (!force && store.get('tutorial') === 'done') return;
  let step = 0;

  const dots = h('div', { class: 'tut-dots' },
    Array.from({ length: STEPS }, (_, i) => h('i', { 'aria-hidden': 'true' })));
  const body = h('div');
  const back = h('button', { type: 'button', class: 'btn quiet', onclick: () => { step = Math.max(0, step - 1); render(); } }, t('tutBack'));
  const skip = h('button', { type: 'button', class: 'btn quiet', onclick: close }, t('tutSkip'));
  const next = h('button', { type: 'button', class: 'btn primary', onclick: () => { step < STEPS - 1 ? (step += 1, render()) : close(); } });

  const overlay = h('div', { class: 'tut-backdrop' },
    h('div', { class: 'tut-card', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('tutTitle') },
      h('h2', {}, t('tutTitle')), body, dots,
      h('div', { class: 'tut-actions' }, skip, h('span', {}, back, next))));
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  addEventListener('keydown', onKey);
  overlay.addEventListener('tut-close', () => removeEventListener('keydown', onKey));

  function render() {
    body.replaceChildren(
      h('p', {}, t(`tut${step + 1}B`)));
    dots.querySelectorAll('i').forEach((d, i) => d.classList.toggle('on', i <= step));
    back.hidden = step === 0;
    next.textContent = step === STEPS - 1 ? t('tutDone') : t('tutNext');
  }

  function close() {
    store.set('tutorial', 'done');
    removeEventListener('keydown', onKey);
    overlay.remove();
  }

  render();
  root.append(overlay);
}

// Small floating ? button so the tutorial can be reopened at any time.
export function helpButton(root) {
  return h('button', { type: 'button', class: 'btn tut-help', 'aria-label': t('tutTitle'), title: t('tutTitle'),
    onclick: () => tutorial(root, true) }, '?');
}
