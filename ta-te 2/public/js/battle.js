import { t, store } from './i18n.js';
import { h, button, strip, cellBlock, cellName } from './ui.js';
import { noteList } from './rhythm.js';
import { play, openMic, audio, tapSound } from './audio.js';
import { detectOnsets, score } from './listen.js';
import { STAGES, countBars, loadRhythm, scoreGuardian, starsFor } from './battle-rules.js';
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
  let progress = { warmth: 100, blessing: 0, turns: 0, accuracySum: 0 };
  let take = null, mic = null, run = 0, tapping = false, previous = null;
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

  const panel = h('div', { class: 'panel guardian-panel' });
  const show = (...items) => panel.replaceChildren(...items.filter(Boolean));
  const blessingFill = h('i');
  const warmthFill = h('i');
  const blessingValue = h('b');
  const warmthValue = h('b');
  const guardianSpeech = h('p', { class: 'guardian-speech', 'aria-live': 'polite' }, t('guardianRiddle'));
  const guardianStatus = h('div', { class: 'guardian-status' },
    h('div', { class: 'meter-caption' }, h('strong', {}, t('guardianName')), h('span', {}, t('blessing'))),
    h('div', { class: 'progress-track blessing-track' }, blessingFill),
    h('div', { class: 'meter-number' }, blessingValue));
  const warmthStatus = h('div', { class: 'warmth-status' },
    h('div', { class: 'meter-caption' }, h('strong', {}, t('yourShip')), h('span', {}, t('warmth'))),
    h('div', { class: 'progress-track warmth-track' }, warmthFill),
    h('div', { class: 'meter-number' }, warmthValue));

  const skyEl = h('div');
  skyEl.innerHTML = sky(((stage - 1) % 7) + 1);
  const look = bossLook(stage);
  const guardianEl = art(look.art, 'fighter guardian');
  guardianEl.firstChild.style.filter = `hue-rotate(${look.hue}deg)`;
  const cupEl = art(SHIP, 'fighter ship player-cup');
  const scene = h('div', { class: 'scene guardian-scene', dir: 'ltr' },
    skyEl.firstChild, guardianStatus, guardianEl, guardianSpeech, cupEl, warmthStatus);
  const updateMeters = () => {
    blessingFill.style.width = `${progress.blessing}%`;
    warmthFill.style.width = `${progress.warmth}%`;
    blessingValue.textContent = `${progress.blessing}%`;
    warmthValue.textContent = `${progress.warmth}%`;
    cupEl.className = `fighter ship player-cup cold-${Math.min(4, Math.floor((100 - progress.warmth) / 25))}`;
    cupEl.classList.toggle('frozen', progress.warmth <= 0);
    scene.classList.toggle('cup-frozen', progress.warmth <= 0);
  };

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
    updateMeters();
    const guardBtn = (guard) => h('button', {
      type: 'button', class: `btn chip${currentGuard === guard ? ' on' : ''}`,
      'aria-pressed': String(currentGuard === guard),
      onclick: () => { currentGuard = guard; choose(); },
    }, t(guard));
    const frozen = progress.warmth <= 0;
    show(
      h('h2', {}, t('guardianTrialTitle')),
      h('p', { class: 'story' }, t('guardianStory', { tea: teaName(stage) })),
      h('p', { class: 'status', 'aria-live': 'polite' }, message || t(frozen ? 'cupFrozen' : 'guardianPrompt')),
      h('div', { class: 'choices' }, guardBtn('learn'), guardBtn('mix'), guardBtn('master')),
      h('div', { class: 'actions' },
        frozen
          ? button(t('thawCup'), () => { progress.warmth = 55; updateMeters(); choose(t('cupThawed')); }, 'primary')
          : button(t('begin'), () => (savedLag() === null ? calibrate() : challenge()), 'primary'),
        button(t(tapping ? 'useVoice' : 'tapInstead'), () => {
          tapping = !tapping;
          if (!tapping && savedLag() === null) calibrate(); else choose();
        }, 'quiet'),
        tapping ? null : button(t('recalibrate'), () => calibrate(), 'quiet')),
      tapping ? h('p', { class: 'note' }, t('tapPracticeNote')) : null);
  }

  function challenge() {
    halt();
    if (progress.warmth <= 0) { choose(t('cupFrozen')); return; }
    const loaded = loadRhythm(stage, currentGuard, previous);
    previous = loaded.bar;
    const view = strip(loaded.bar, { meter: loaded.meter });
    const holder = h('div', { class: 'challenge-rhythm' }, view);
    const status = h('p', { class: 'status', 'aria-live': 'polite' }, t(tapping ? 'readyTap' : 'readySay'));
    const taps = [];
    const onTap = (event) => { event.preventDefault(); if (!take) return; taps.push(audio().currentTime); tapSound(); };
    const pad = tapping ? h('button', { type: 'button', class: 'pad', onpointerdown: onTap,
      onkeydown: (event) => { if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) onTap(event); } }, t('tapHere')) : null;
    const go = button(t('singNow'), begin, 'primary');
    const hear = button(t('listen'), () => {
      take?.stop();
      take = play(loaded.bar, { meter: loaded.meter, bpm: loaded.bpm, onNote: (n) => view.light(n), onEnd: () => { take = null; view.light(null); } });
    });
    const back = button(t('backToGuardian'), () => choose(), 'quiet');

    async function begin() {
      halt();
      const mine = run;
      go.disabled = hear.disabled = back.disabled = true;
      audio();
      levels.length = 0;
      taps.length = 0;
      if (!tapping) {
        let opened;
        try { opened = await openMic(level); } catch { tapping = true; choose(t('noMicTap')); return; }
        if (mine !== run) { opened.cancel(); return; }
        mic = opened;
      }
      take = play(loaded.bar, { meter: loaded.meter, bpm: loaded.bpm, sound: false,
        onCount: (n) => { status.textContent = n || t(tapping ? 'goTap' : 'go'); },
        onNote: (note) => view.light(note),
        onEnd: () => resolve(loaded, view, status, taps, mine) });
      pad?.focus();
    }

    show(h('h2', {}, t('guardianTrialTitle')), holder,
      h('p', { class: 'note' }, `${loaded.meter} · ${loaded.bpm} BPM · ${countBars(loaded.bar, loaded.meter)} ${t('bars')}`),
      status, tapping ? pad : wave,
      h('div', { class: 'actions' }, go, hear, back));
  }

  async function resolve(loaded, view, status, taps, mine) {
    const done = take; take = null;
    view.light(null);
    scene.scrollIntoView({ block: 'nearest', behavior: still() ? 'auto' : 'smooth' });
    let heard = taps;
    if (!tapping) {
      const { frames, url } = await mic.finish();
      mic = null;
      if (url) URL.revokeObjectURL(url);
      if (mine !== run) return;
      heard = detectOnsets(frames.filter((frame) => frame.t > done.start - 0.25 && frame.t < done.end + 0.35));
      if (!heard.length) { choose(t('heardNothing')); return; }
    }
    const judged = score(done.expected, heard, tapping ? null : savedLag());
    view.mark(noteList(loaded.bar), judged.results);
    const bars = countBars(loaded.bar, loaded.meter);
    progress = scoreGuardian(progress, judged.results, judged.extra);
    updateMeters();
    status.textContent = `${Math.round(progress.accuracy * 100)}% · ${t('blessing')} +${Math.round(progress.accuracy * 18)} · ${t('warmth')} ${Math.round(progress.warmth)}%`;
    panel.querySelectorAll('.actions').forEach((actions) => actions.replaceChildren());
    const feedback = h('p', { class: 'status', 'aria-live': 'polite' },
      progress.warmth <= 0 ? t('cupFrozen') : (progress.accuracy >= 0.92 ? t('guardianImpressed') : t('guardianFeedback')));
    show(holderForFeedback(view), feedback,
      h('p', { class: 'note' }, `${t('accuracyLabel')}: ${Math.round(progress.accuracy * 100)}% · ${bars} ${t('bars')}`),
      h('div', { class: 'actions' }, button(progress.warmth <= 0 ? t('thawCup') : t('nextChallenge'), () => {
        if (progress.warmth <= 0) { progress.warmth = 55; updateMeters(); }
        if (progress.blessing >= 100) finish();
        else choose();
      }, 'primary')));
    if (progress.blessing >= 100) {
      panel.querySelector('.actions')?.replaceChildren(button(t('claimBlessing'), finish, 'primary'));
    }
  }

  function holderForFeedback(view) {
    return h('div', { class: 'result-rhythm' }, view);
  }

  function finish() {
    halt();
    const stars = starsFor(progress);
    if (stars > Number(store.get(`won${stage}`) || 0)) store.set(`won${stage}`, stars);
    guardianSpeech.textContent = t('guardianBlessingSpeech', { tea: teaName(stage) });
    show(
      h('h2', { class: 'verdict' }, t('blessingEarned')),
      h('p', { class: 'reward' }, t('newTea', { tea: teaName(stage) })),
      starRow(stars),
      h('p', {}, t('accuracy', { n: Math.round((100 * progress.accuracySum) / Math.max(1, progress.turns)), turns: progress.turns })),
      h('div', { class: 'actions' },
        stage < STAGES.length ? h('a', { class: 'btn primary', href: `#battle/${stage + 1}` }, t('nextStage')) : null,
        button(t('playAgain'), () => { cleanup = battle(root, stage); }, 'quiet'),
        h('a', { class: 'btn', href: '#' }, t('toMap'))));
  }

  root.replaceChildren(
    h('div', { class: 'battle-top' }, h('a', { href: '#', class: 'btn quiet' }, t('toMap')), h('h1', {}, stageName(stage))),
    scene, panel);
  updateMeters();
  show(h('p', { class: 'meters' }, t('meter'), ' ', h('strong', { dir: 'ltr' }, config.meters.join('   '))),
    h('p', { class: 'story' }, t('guardianIntro')),
    h('div', { class: 'figures', dir: 'ltr' }, config.fresh.map((id) => h('button', {
      type: 'button', class: 'brick', 'aria-label': cellName(id),
      onclick: () => { take?.stop(); take = play([id], { meter: id.startsWith('c') ? '6/8' : id.startsWith('x') ? '17/16' : '4/4', bpm: 70 }); },
    }, cellBlock(id)))),
    h('div', { class: 'actions' }, button(t('meetGuardian'), () => (savedLag() === null ? calibrate() : choose()), 'primary')));
  let cleanup = halt;
  return () => cleanup();
}
