import { t, store } from './i18n.js';
import { h, button, strip, cellBlock, cellName } from './ui.js';
import { noteList } from './rhythm.js';
import { lang } from './i18n.js';
import { play, openMic, audio, tapSound } from './audio.js';
import { detectOnsets, score } from './listen.js';
import { STAGES, full, newFight, loadRhythm, fire, outcome, starsFor } from './battle-rules.js';
import { SHIP, sky } from './battle-art.js';
import { stageName, teaName, bossLook, unlocked } from './galaxy.js';

const CAL_BPM = 70;
const art = (markup, cls) => { const d = h('div', { class: cls }); d.innerHTML = markup; return d; };
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const savedLag = () => (store.get('lag') === null ? null : Number(store.get('lag')));
const starRow = (n) => h('div', { class: 'stars', dir: 'ltr', 'aria-label': `${n} / 3` }, [1, 2, 3].map((i) => h('span', { class: i <= n ? 'full' : '' })));

export function battle(root, stage) {
  if (!unlocked(stage)) { location.hash = '#'; return () => {}; }
  const config = STAGES[stage - 1];
  const max = full(stage);
  let fight = newFight(stage);
  let take = null, mic = null, run = 0;
  let tapping = false;
  let previous = null;
  let currentGuard = 'mix';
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

  function choose(message) {
    halt();
    const guardBtn = (g) => h('button', { type: 'button', class: `chip${currentGuard === g ? ' on' : ''}`, onclick: () => { currentGuard = g; choose(); } }, t(g));
    const card = (id) => h('button', { type: 'button', class: `weapon ${id}`, onclick: () => aim(id, 'attack') },
      h('strong', {}, t(id)), h('span', {}, t(`${id}Hint`)));
    show(
      h('p', { class: 'status', 'aria-live': 'polite' }, message || t(fight.shield > 0 ? 'shieldUp' : 'shieldDown')),
      h('div', { class: 'choices' }, guardBtn('learn'), guardBtn('mix'), guardBtn('master')),
      h('div', { class: 'weapons' }, card('cannon'), card('blasters'),
        h('button', { type: 'button', class: 'weapon defend', onclick: () => aim('cannon', 'defend') },
          h('strong', {}, t('defend')), h('span', {}, t('defendHint')))),
      h('div', { class: 'actions' },
        button(t(tapping ? 'useVoice' : 'tapInstead'), () => { tapping = !tapping; if (!tapping && savedLag() === null) calibrate(); else choose(); }, 'quiet'),
        tapping ? null : button(t('recalibrate'), () => calibrate(), 'quiet')),
      tapping ? h('p', { class: 'note' }, t('tapWeaker')) : null);
  }

  function aim(weapon, stance = 'attack') {
    halt();
    const loaded = loadRhythm(stage, weapon, currentGuard, previous);
    previous = loaded.bar;
    let view = strip(loaded.bar, { meter: loaded.meter });
    const holder = h('div', {}, view);
    const status = h('p', { class: 'status', 'aria-live': 'polite' }, t(tapping ? 'readyTap' : 'readySay'));
    let taps = [];
    const onTap = (e) => { e.preventDefault(); if (!take) return; taps.push(audio().currentTime); tapSound(); };
    const pad = tapping ? h('button', { type: 'button', class: 'pad', onpointerdown: onTap,
      onkeydown: (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) onTap(e); } }, t('tapHere')) : null;
    const go = button(t('fire'), begin, 'primary');
    const hear = button(t('listen'), () => {
      take?.stop();
      take = play(loaded.bar, { meter: loaded.meter, bpm: loaded.bpm, onNote: (n) => view.light(n), onEnd: () => { take = null; view.light(null); } });
    });
    const back = button(t('changeWeapon'), () => choose(), 'quiet');

    async function begin() {
      halt();
      const mine = run;
      go.disabled = hear.disabled = back.disabled = true;
      view = strip(loaded.bar, { meter: loaded.meter });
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
      take = play(loaded.bar, { meter: loaded.meter, bpm: loaded.bpm, sound: false,
        onCount: (n) => { status.textContent = n || t(tapping ? 'goTap' : 'go'); },
        onNote: (note) => view.light(note),
        onEnd: () => resolve(weapon, loaded.bar, view, status, taps, mine, loaded.bpm) });
      pad?.focus();
    }

    show(h('h2', {}, (stance === 'defend' ? t('defend') : t(weapon)) + ' — ' + t(currentGuard)), holder, status, tapping ? pad : wave,
      h('div', { class: 'actions' }, go, hear, back));
  }

  async function resolve(weapon, bar, view, status, taps, mine, bpm) {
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
      if (!heard.length) { choose(t('heardNothing')); return; }
    }
    const judged = score(done.expected, heard, tapping ? null : savedLag());
    view.mark(noteList(bar), judged.results);
    const before = fight;
    const bars = Math.round(bar.reduce((n, id) => n + 1, 0) / 4) || 1;
    const volley = fire(before, weapon, judged.results.map((r) => r.status), judged.extra, tapping ? 0.7 : 1, bars, stance);
    fight = volley.fight;
    status.textContent = judged.extra
      ? t('tooMany', { n: judged.extra })
      : `${Math.round(volley.accuracy * 100)}% (${volley.tier})`;
    panel.querySelectorAll('.actions').forEach((a) => a.replaceChildren());

    const gap = 260;
    volley.shots.forEach((shot, i) => later(() => {
      if (stance === 'defend') {
        projectile('bean', 'bot', 'ship', () => {
          if (shot.damage) {
            projectile(weapon === 'cannon' ? 'leaf' : 'flower', 'ship', 'bot', () => {
              set('shield', shot.shield); set('hull', shot.hull);
              float('bot', `-${shot.damage}`);
            });
          }
          if (fight.incoming) {
            set('ship', fight.ship); float('ship', `-${fight.incoming}`); shake('ship'); burst('ship', '#ff3d6e');
          } else float('ship', t('blocked'));
        });
        return;
      }
      if (shot.status === 'miss' || shot.damage === 0) { float('bot', t('missed')); return; }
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
      set('shield', fight.shield);
      if (fight.raised) float('bot', t('shieldRaised'));
      if (stance !== 'defend' && fight.incoming) {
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
    if (stars > Number(store.get(`won${stage}`) || 0)) store.set(`won${stage}`, stars);
    const loser = end === 'won' ? 'bot' : 'ship';
    [0, 180, 360].forEach((ms) => later(() => burst(loser, '#ffc62e'), ms));
    who[loser].classList.add('down');
    show(
      h('h2', { class: 'verdict' }, t(end === 'won' ? 'won' : 'lost')),
      end === 'won' ? h('p', { class: 'reward' }, t('newTea', { tea: teaName(stage) })) : null,
      end === 'won' ? starRow(stars) : null,
      h('p', {}, t('accuracy', { n: Math.round((100 * fight.accuracySum) / Math.max(1, fight.turns)), turns: fight.turns })),
      h('div', { class: 'actions' },
        end === 'won' && stage < STAGES.length ? h('a', { class: 'btn primary', href: `#battle/${stage + 1}` }, t('nextStage')) : null,
        button(t('playAgain'), () => { cleanup = battle(root, stage); }, end === 'won' ? '' : 'primary'),
        h('a', { class: 'btn', href: '#' }, t('toMap'))));
  }

  const meter = (key) => {
    const fill = h('i');
    const value = h('b');
    return { el: h('div', { class: `gauge g-${key}` }, h('span', {}, t(`g_${key}`)), h('div', {}, fill), value), fill, value };
  };
  const gauges = { shield: meter('shield'), hull: meter('hull'), ship: meter('ship') };
  const shipEl = art(SHIP, 'fighter ship');
  const look = bossLook(stage);
  const botEl = art(look.art, 'fighter bot');
  botEl.firstChild.style.filter = `hue-rotate(${look.hue}deg)`;
  const bubble = h('div', { class: 'bubble' });
  botEl.append(bubble);
  function set(key, v) {
    gauges[key].fill.style.width = `${(100 * v) / max[key]}%`;
    gauges[key].value.textContent = v;
    if (key === 'shield') bubble.classList.toggle('gone', v <= 0);
  }
  const panelFor = (who, ...keys) => h('div', { class: `side ${who}`, dir: lang === 'he' ? 'rtl' : 'ltr' },
    h('strong', {}, t(who)), h('div', {}, keys.map((k) => gauges[k].el)));
  const skyEl = h('div');
  skyEl.innerHTML = sky(((stage - 1) % 7) + 1);
  const scene = h('div', { class: 'scene', dir: 'ltr' }, skyEl.firstChild,
    panelFor('rival', 'shield', 'hull'), botEl, shipEl, panelFor('you', 'ship'));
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
    h('div', { class: 'battle-top' }, h('a', { href: '#', class: 'btn quiet' }, t('toMap')), h('h1', {}, stageName(stage))),
    scene, panel);
  Object.keys(gauges).forEach((k) => set(k, fight[k]));
  let cleanup = halt;

  const { fresh } = config;
  const meterOf = (id) => (id.startsWith('c') ? '6/8' : id.startsWith('x') ? '17/16' : '4/4');
  show(
    h('p', { class: 'meters' }, t('meter'), ' ', h('strong', { dir: 'ltr' }, config.meters.join('   '))),
    h('p', { class: 'story' }, t('newHere')),
    h('div', { class: 'figures', dir: 'ltr' }, fresh.map((id) => h('button', { type: 'button', class: 'brick', 'aria-label': cellName(id),
      onclick: () => { take?.stop(); take = play([id], { meter: meterOf(id), bpm: 70 }); } }, cellBlock(id)))),
    h('div', { class: 'actions' }, button(t('begin'), () => (savedLag() === null ? calibrate() : choose()), 'primary')));
  return () => cleanup();
}
