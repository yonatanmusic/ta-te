import { t, store } from './i18n.js';
import { h, button, strip, cellBlock, cellName } from './ui.js';
import { noteList } from './rhythm.js';
import { lang } from './i18n.js';
import { play, openMic, audio, tapSound } from './audio.js';
import { detectOnsets, score } from './listen.js';
import { STAGES, full, newFight, loadRhythm, fire, outcome, starsFor } from './battle-rules.js';
import { SHIP, BOSSES, sky } from './battle-art.js';

const CAL_BPM = 70;
export const stageName = (n) => `${t('level')} ${lang === 'he' ? ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ז׳'][n - 1] : n}`;
const starRow = (n) => h('div', { class: 'stars', dir: 'ltr', 'aria-label': `${n} / 3` }, [1, 2, 3].map((i) => h('span', { class: i <= n ? 'full' : '' })));

// The level list.
export function stages(root) {
  root.replaceChildren(h('h1', {}, t('battleTitle')), h('p', {}, t('battleHint')),
    h('div', { class: 'stage-list' }, STAGES.map((s, i) => h('a', { href: `#battle/${i + 1}`, class: `stage-card look-${i + 1}` },
      art(BOSSES[i], 'thumb'),
      h('div', {}, h('strong', {}, stageName(i + 1)), h('span', {}, t(`teach${i + 1}`)), starRow(Number(store.get(`stars${i + 1}`) || 0)))))));
}

const art = (markup, cls) => { const d = h('div', { class: cls }); d.innerHTML = markup; return d; };
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const savedLag = () => (store.get('lag') === null ? null : Number(store.get('lag')));

export function battle(root, stage) {
  const config = STAGES[stage - 1];
  const max = full(stage);
  let fight = newFight(stage);
  let take = null, mic = null, run = 0;
  let tapping = false;
  let previous = null;
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
  const halt = () => {
    run++;
    take?.stop(); take = null;
    mic?.cancel(); mic = null;
    timers.forEach(clearTimeout); timers.clear();
  };

  const wave = h('canvas', { width: 320, height: 44, class: 'wave', 'aria-hidden': 'true' });
  const levels = [];
  function level(value) {
    levels.push(value);
    if (levels.length % 4) return;
    const g = wave.getContext('2d');
    g.clearRect(0, 0, 320, 44);
    g.fillStyle = '#19c6a0';
    levels.slice(-320).filter((_, i) => i % 4 === 0).forEach((v, i) => {
      const tall = Math.max(2, Math.min(44, v * 260));
      g.fillRect(i * 4, (44 - tall) / 2, 3, tall);
    });
  }

  const panel = h('div', { class: 'panel' });
  const show = (...items) => panel.replaceChildren(...items.filter(Boolean));

  // ---- Calibration: say "ta" with the dot, so we learn this phone's delay. ----
  function calibrate(message) {
    halt();
    const bar = ['q', 'q', 'q', 'q', 'q', 'q', 'q', 'q'];
    const view = strip(bar);
    const status = h('p', { class: 'status', 'aria-live': 'polite' }, message || '');
    const go = button(t('calStart'), begin, 'primary');
    async function begin() {
      halt();
      const mine = run;
      go.disabled = true;
      audio();
      levels.length = 0;
      let opened;
      try { opened = await openMic(level); } catch { tapping = true; choose(t('noMicTap')); return; }
      if (mine !== run) { opened.cancel(); return; }
      mic = opened;
      take = play(bar, { bpm: CAL_BPM, sound: false,
        onCount: (n) => { status.textContent = n || t('go'); },
        onNote: (note) => view.light(note),
        onEnd: async () => {
          const done = take; take = null;
          const { frames, url } = await mic.finish();
          mic = null;
          if (url) URL.revokeObjectURL(url);
          if (mine !== run) return;
          const heard = detectOnsets(frames.filter((f) => f.t > done.start - 0.2 && f.t < done.end + 0.35));
          const gaps = heard.map((time) => {
            const near = done.expected.reduce((a, b) => (Math.abs(b - time + 0.1) < Math.abs(a - time + 0.1) ? b : a));
            return time - near;
          }).filter((d) => d > -0.2 && d < 0.4).sort((a, b) => a - b);
          if (gaps.length < 5) { calibrate(t('calFail')); return; }
          store.set('lag', gaps[Math.floor(gaps.length / 2)].toFixed(3));
          choose(t('calDone'));
        } });
    }
    show(h('h2', {}, t('calTitle')), h('p', {}, t('calHelp')), view, status, wave,
      h('div', { class: 'actions' }, go, button(t('tapInstead'), () => { tapping = true; choose(); }, 'quiet')));
  }

  // ---- Choose a weapon ----
  function choose(message) {
    halt();
    const card = (id) => h('button', { type: 'button', class: `weapon ${id}`, onclick: () => aim(id) },
      h('strong', {}, t(id)), h('span', {}, t(`${id}Hint`)));
    show(
      h('p', { class: 'status', 'aria-live': 'polite' }, message || t(fight.shield > 0 ? 'shieldUp' : 'shieldDown')),
      h('div', { class: 'weapons' }, card('cannon'), card('blasters')),
      h('div', { class: 'actions' },
        button(t(tapping ? 'useVoice' : 'tapInstead'), () => { tapping = !tapping; if (!tapping && savedLag() === null) calibrate(); else choose(); }, 'quiet'),
        tapping ? null : button(t('recalibrate'), () => calibrate(), 'quiet')),
      tapping ? h('p', { class: 'note' }, t('tapWeaker')) : null);
  }

  // ---- Say the rhythm to fire ----
  function aim(weapon) {
    halt();
    const { bar, meter } = loadRhythm(stage, weapon, previous);
    previous = bar;
    let view = strip(bar, { meter });
    const holder = h('div', {}, view);
    const status = h('p', { class: 'status', 'aria-live': 'polite' }, t(tapping ? 'readyTap' : 'readySay'));
    let taps = [];
    const onTap = (e) => { e.preventDefault(); if (!take) return; taps.push(audio().currentTime); tapSound(); };
    const pad = tapping ? h('button', { type: 'button', class: 'pad', onpointerdown: onTap,
      onkeydown: (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) onTap(e); } }, t('tapHere')) : null;
    const go = button(t('fire'), begin, 'primary');
    const hear = button(t('listen'), () => {
      take?.stop();
      take = play(bar, { meter, bpm: config.bpm, onNote: (n) => view.light(n), onEnd: () => { take = null; view.light(null); } });
    });
    const back = button(t('changeWeapon'), () => choose(), 'quiet');

    async function begin() {
      halt();
      const mine = run;
      go.disabled = hear.disabled = back.disabled = true;
      view = strip(bar, { meter });
      holder.replaceChildren(view);
      audio();
      levels.length = 0;
      taps = [];
      if (!tapping) {
        let opened;
        try { opened = await openMic(level); } catch { tapping = true; choose(t('noMicTap')); return; }
        if (mine !== run) { opened.cancel(); return; }
        mic = opened;
      }
      take = play(bar, { meter, bpm: config.bpm, sound: false,
        onCount: (n) => { status.textContent = n || t(tapping ? 'goTap' : 'go'); },
        onNote: (note) => view.light(note),
        onEnd: () => resolve(weapon, bar, view, status, taps, mine) });
      pad?.focus();
    }

    show(h('h2', {}, t(weapon)), holder, status, tapping ? pad : wave,
      h('div', { class: 'actions' }, go, hear, back));
  }

  async function resolve(weapon, bar, view, status, taps, mine) {
    const done = take; take = null;
    view.light(null);
    scene.scrollIntoView({ block: 'nearest', behavior: still() ? 'auto' : 'smooth' });
    let heard = taps;
    if (!tapping) {
      const { frames, url } = await mic.finish();
      mic = null;
      if (url) URL.revokeObjectURL(url);
      if (mine !== run) return;
      heard = detectOnsets(frames.filter((f) => f.t > done.start - 0.25 && f.t < done.end + 0.35));
      // Silence is usually a microphone problem, so it costs nothing.
      if (!heard.length) { choose(t('heardNothing')); return; }
    }
    const judged = score(done.expected, heard, tapping ? null : savedLag());
    view.mark(noteList(bar), judged.results);
    const before = fight;
    const volley = fire(before, weapon, judged.results.map((r) => r.status), judged.extra, tapping ? 0.7 : 1);
    fight = volley.fight;
    status.textContent = t('hits', { a: volley.shots.filter((s) => s.status !== 'missed').length, b: volley.shots.length });
    panel.querySelectorAll('.actions').forEach((a) => a.replaceChildren());

    const gap = 260;
    volley.shots.forEach((shot, i) => later(() => {
      if (shot.status === 'missed') { float('ship', t('missed')); return; }
      shipEl.animate([{ translate: '0' }, { translate: '-6px 4px' }, { translate: '0' }], { duration: 160 });
      projectile(weapon === 'cannon' ? 'leaf' : 'flower', 'ship', 'bot', () => {
        set('shield', shot.shield); set('hull', shot.hull);
        float('bot', `-${shot.damage}`);
        burst('bot', shot.onShield ? '#8fd6ff' : '#ffc62e');
        shake('bot');
      });
    }, i * gap));
    let at = volley.shots.length * gap + 600;
    later(() => {
      set('shield', fight.shield); set('heat', volley.shots.length ? fight.heat : 0);
      if (fight.raised) float('bot', t('shieldRaised'));
      if (fight.overheated) float('ship', t('overheat'));
      if (fight.incoming) {
        later(() => projectile('bean', 'bot', 'ship', () => {
          set('ship', fight.ship); float('ship', `-${fight.incoming}`); shake('ship'); burst('ship', '#ff3d6e'); shake('scene');
        }), 350);
      }
    }, at);
    later(() => {
      const end = outcome(fight);
      if (end) { finish(end); return; }
      panel.append(h('div', { class: 'actions' }, button(t('nextTurn'), () => choose(), 'primary')));
    }, at + 1100);
  }

  function finish(end) {
    halt();
    const stars = end === 'won' ? starsFor(fight) : 0;
    if (stars > Number(store.get(`stars${stage}`) || 0)) store.set(`stars${stage}`, stars);
    const loser = end === 'won' ? 'bot' : 'ship';
    [0, 180, 360].forEach((ms) => later(() => burst(loser, '#ffc62e'), ms));
    who[loser].classList.add('down');
    show(
      h('h2', { class: 'verdict' }, t(end === 'won' ? 'won' : 'lost')),
      end === 'won' ? starRow(stars) : null,
      h('p', {}, t('accuracy', { n: Math.round((100 * fight.hit) / Math.max(1, fight.notes)), turns: fight.turns })),
      h('div', { class: 'actions' },
        end === 'won' && stage < STAGES.length ? h('a', { class: 'btn primary', href: `#battle/${stage + 1}` }, t('nextStage')) : null,
        button(t('playAgain'), () => { cleanup = battle(root, stage); }, end === 'won' ? '' : 'primary'),
        h('a', { class: 'btn', href: '#battle' }, t('allStages'))));
  }

  // ---- The scene ----
  const meter = (key) => {
    const fill = h('i');
    const value = h('b');
    return { el: h('div', { class: `gauge g-${key}` }, h('span', {}, t(`g_${key}`)), h('div', {}, fill), value), fill, value };
  };
  const gauges = { shield: meter('shield'), hull: meter('hull'), ship: meter('ship'), heat: meter('heat') };
  const shipEl = art(SHIP, 'fighter ship');
  const botEl = art(BOSSES[stage - 1], 'fighter bot');
  const bubble = h('div', { class: 'bubble' });
  botEl.append(bubble);
  function set(key, v) {
    gauges[key].fill.style.width = `${(100 * v) / max[key]}%`;
    gauges[key].value.textContent = v;
    if (key === 'shield') bubble.classList.toggle('gone', v <= 0);
    if (key === 'heat') shipEl.classList.toggle('hot', v >= 60);
  }
  // Each side has its own panel, right next to its own fighter.
  const panelFor = (who, ...keys) => h('div', { class: `side ${who}`, dir: lang === 'he' ? 'rtl' : 'ltr' },
    h('strong', {}, t(who)), h('div', {}, keys.map((k) => gauges[k].el)));
  const skyEl = h('div');
  skyEl.innerHTML = sky(stage);
  const scene = h('div', { class: 'scene', dir: 'ltr' }, skyEl.firstChild,
    panelFor('rival', 'shield', 'hull'), botEl, shipEl, panelFor('you', 'ship', 'heat'));
  const who = { ship: shipEl, bot: botEl, scene };
  const centre = (el) => {
    const a = scene.getBoundingClientRect(), b = el.getBoundingClientRect();
    return [b.left - a.left + b.width / 2, b.top - a.top + b.height / 2];
  };
  function projectile(kind, from, to, arrive) {
    const p = h('div', { class: `shot ${kind}` });
    scene.append(p);
    const [x1, y1] = centre(who[from]), [x2, y2] = centre(who[to]);
    const move = p.animate([
      { transform: `translate(${x1}px, ${y1}px) rotate(0) scale(.6)` },
      { transform: `translate(${x2}px, ${y2}px) rotate(540deg) scale(1.2)` },
    ], { duration: still() ? 1 : 420, easing: 'ease-in' });
    move.onfinish = () => { p.remove(); arrive(); };
  }
  function burst(target, color) {
    if (still()) return;
    const [x, y] = centre(who[target]);
    for (let i = 0; i < 10; i++) {
      const bit = h('div', { class: 'spark', style: `left:${x}px; top:${y}px; background:${color}` });
      scene.append(bit);
      const angle = (i / 10) * Math.PI * 2, far = 35 + Math.random() * 35;
      bit.animate([{ transform: 'translate(0, 0) scale(1.4)', opacity: 1 },
        { transform: `translate(${Math.cos(angle) * far}px, ${Math.sin(angle) * far}px) scale(.2)`, opacity: 0 }],
      { duration: 450, easing: 'ease-out' }).onfinish = () => bit.remove();
    }
  }
  function float(target, text) {
    const [x, y] = centre(who[target]);
    const label = h('div', { class: 'float', style: `left:${x}px; top:${y - 30}px` }, text);
    scene.append(label);
    later(() => label.remove(), 900);
  }
  function shake(target) {
    if (!still()) who[target].animate([{ translate: '0' }, { translate: '8px' }, { translate: '-6px' }, { translate: '0' }], { duration: 240 });
  }

  root.replaceChildren(
    h('div', { class: 'battle-top' }, h('a', { href: '#battle', class: 'btn quiet' }, t('allStages')), h('h1', {}, stageName(stage))),
    scene, panel);
  Object.keys(gauges).forEach((k) => set(k, fight[k]));
  let cleanup = halt;

  const fresh = config.fresh.split(' ');
  const meterOf = (id) => (id.startsWith('c') ? '6/8' : '4/4');
  show(
    h('p', { class: 'story' }, t('newHere')),
    h('div', { class: 'figures', dir: 'ltr' }, fresh.map((id) => h('button', { type: 'button', class: 'brick', 'aria-label': cellName(id),
      onclick: () => { take?.stop(); take = play([id], { meter: meterOf(id), bpm: config.bpm }); } }, cellBlock(id)))),
    h('div', { class: 'actions' }, button(t('begin'), () => (savedLag() === null ? calibrate() : choose()), 'primary')));
  return () => cleanup();
}
