import { t, store } from './i18n.js?v=22';
import { generate, makeOptions, same, noteList, palette, barTicks, CELLS, METERS, LEVELS, BARS } from './rhythm.js';
import { play, openMic, tapSound, audio } from './audio.js';
import { detectOnsets, score } from './listen.js';
import { fits, full } from './slots.js';
import { h, button, strip, choices, cellBlock, cellName, meterSelect } from './ui.js';

const PRACTICE_DAILY_CAP = 40;
async function earnPracticePoints(requested) {
  const response = await fetch('/api/progress/practice', {
    method: 'POST', credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ points: requested }),
  });
  if (response.status !== 401) {
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'practice_reward_failed');
    store.set('rp', data.rhythmPoints);
    return { earned: data.pointsAwarded, balance: data.rhythmPoints, capped: data.dailyCapReached };
  }
  const today = new Date().toISOString().slice(0, 10);
  const used = store.get('practiceRewardDate') === today ? Number(store.get('practiceRewardPoints') || 0) : 0;
  const earned = Math.max(0, Math.min(requested, PRACTICE_DAILY_CAP - used));
  const balance = Number(store.get('rp') || 0) + earned;
  store.set('practiceRewardDate', today); store.set('practiceRewardPoints', used + earned); store.set('rp', balance);
  return { earned, balance, capped: used + earned >= PRACTICE_DAILY_CAP };
}
const practiceRewardLine = (reward) => h('p', { class: 'reward-points' },
  reward.earned ? t('practiceRpEarned', { n: reward.earned }) : reward.capped ? t('practiceRpCap') : t('practiceRpTryAgain'));

export function practice(root, mode) {
  // Read the active profile when entering Practice, after account hydration has
  // selected the correct guest/account storage scope.
  const settings = {
    level: LEVELS.includes(Number(store.get('level'))) ? Number(store.get('level')) : 1,
    meter: METERS[store.get('meter')] ? store.get('meter') : '4/4',
    bars: BARS.includes(Number(store.get('bars'))) ? Number(store.get('bars')) : 1,
    bpm: Number(store.get('bpm')) || 70,
    words: true,
  };
  let pattern = generate(settings);
  const look = (extra = {}) => ({ meter: settings.meter, ...extra });
  let running = null;
  let mic = null;
  let run = 0; // bumps whenever a take is abandoned
  let url = null;

  const halt = () => {
    run++;
    running?.stop(); running = null;
    mic?.cancel(); mic = null;
    if (url) URL.revokeObjectURL(url);
    url = null;
  };

  const fresh = () => { halt(); pattern = generate(settings, pattern); draw(); };
  const set = (key, value) => { settings[key] = value; store.set(key, value); halt(); pattern = generate(settings); draw(); };

  const toolbar = () => h('div', { class: 'toolbar' },
    choices(t('level'), LEVELS.map((n) => [n, String(n)]), settings.level, (v) => set('level', v)),
    meterSelect(settings.meter, (v) => set('meter', v)),
    choices(t('bars'), BARS.map((n) => [n, String(n)]), settings.bars, (v) => set('bars', v)),
    choices(t('speed'), [[55, t('slow')], [70, t('medium')], [90, t('fast')]], settings.bpm, (v) => set('bpm', v)));

  function listenTo(view, status, after) {
    halt();
    status.textContent = t('countIn');
    running = play(pattern, {
      meter: settings.meter, bpm: settings.bpm,
      onCount: (n) => { status.textContent = n || t('listening'); },
      onNote: (note) => view?.light(note),
      onEnd: () => { running = null; view?.light(null); status.textContent = ''; after?.(); },
    });
  }

  function draw() {
    root.replaceChildren(h('h1', {}, t('train')),
      h('nav', { class: 'tabs' }, ['say', 'match', 'build', 'tap'].map((m) => h('a', { href: `#${m}`, 'aria-current': m === mode ? 'page' : null }, t(`${m}It`)))),
      h('p', { class: 'note' }, t(`${mode}Hint`)), toolbar(), ({ say: speak, tap: speak, match, build }[mode])());
  }

  // Say it and Tap it share a screen: read, perform in time, see the result.
  function speak() {
    const tapping = mode === 'tap';
    let view = strip(pattern, look({ words: settings.words }));
    const status = h('p', { class: 'status', 'aria-live': 'polite' });
    const result = h('div', { class: 'result', 'aria-live': 'polite' });
    const holder = h('div', {}, view);
    let taps = [];
    const onTap = (e) => { e.preventDefault(); if (!running) return; taps.push(audio().currentTime); tapSound(); };
    const pad = tapping && h('button', { type: 'button', class: 'pad', onpointerdown: onTap,
      onkeydown: (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) onTap(e); } }, t('tapHere'));

    async function begin(useMic) {
      halt();
      const mine = run;
      result.replaceChildren();
      view = strip(pattern, look({ words: settings.words }));
      holder.replaceChildren(view);
      taps = [];
      audio();
      if (useMic) {
        let opened;
        try { opened = await openMic(); } catch {
          result.replaceChildren(h('p', {}, t('noMic')), button(t('withoutMic'), () => begin(false)));
          return;
        }
        if (mine !== run) { opened.cancel(); return; }
        mic = opened;
      }
      status.textContent = t('countIn');
      running = play(pattern, {
        meter: settings.meter, bpm: settings.bpm, sound: false,
        onCount: (n) => { status.textContent = n || t(tapping ? 'goTap' : 'go'); },
        onNote: (note) => view.light(note),
        onEnd: () => finish(useMic, mine),
      });
      if (tapping) pad.focus();
    }

    async function finish(useMic, mine) {
      const take = running;
      running = null;
      view.light(null);
      status.textContent = '';
      let heard = taps;
      if (useMic) {
        const recording = await mic.finish();
        mic = null;
        if (mine !== run) return;
        url = recording.url;
        heard = detectOnsets(recording.frames.filter((f) => f.t > take.start - 0.25 && f.t < take.end + 0.35));
      }
      if (!useMic && !tapping) return;
      const playback = url && button(t('yourVoice'), () => new Audio(url).play(), 'quiet');
      if (!heard.length) {
        result.replaceChildren(h('p', {}, tapping ? t('stars0') : t('heardNothing')), playback || '');
        return;
      }
      const saved = store.get('lag');
      const s = score(take.expected, heard, useMic && saved !== null ? Number(saved) : null);
      view.mark(noteList(pattern), s.results);
      const seen = [...new Set(s.results.map((r) => r.status))];
      const requestedReward = [0, 2, 5, 8][s.stars] || 0;
      const reward = requestedReward ? await earnPracticePoints(requestedReward) : { earned: 0, capped: false };
      result.replaceChildren(
        h('div', { class: 'stars', 'aria-label': `${s.stars} / 3` },
          [1, 2, 3].map((i) => h('span', { class: i <= s.stars ? 'full' : '' }))),
        h('h2', {}, t(`stars${s.stars}`)),
        h('p', { class: 'key' }, seen.map((k) => h('span', { class: `mark ${k}` }, t(k)))),
        s.extra ? h('p', {}, t('extra', { n: s.extra })) : '',
        practiceRewardLine(reward), playback || '');
    }

    const wordsToggle = button(t(settings.words ? 'hideWords' : 'showWords'), () => {
      settings.words = !settings.words; halt(); draw();
    }, 'quiet');

    return h('section', {}, holder, status,
      h('div', { class: 'actions' },
        button(t('start'), () => begin(!tapping), 'primary'),
        button(t('listen'), () => listenTo(view, status), ''),
        button(t('next'), fresh)),
      pad || h('p', { class: 'note' }, t('headphones')),
      result, wordsToggle);
  }

  function match() {
    const options = makeOptions(pattern, settings);
    const status = h('p', { class: 'status', 'aria-live': 'polite' }, t('pickOne'));
    const after = h('div', { class: 'actions' });
    let done = false;
    const cards = options.map((o) => {
      const view = strip(o, look({ small: true }));
      const card = h('button', { type: 'button', class: 'option', onclick: async () => {
        if (done) return;
        done = true;
        halt();
        const ok = same(o, pattern);
        card.classList.add(ok ? 'is-right' : 'is-wrong');
        cards[options.findIndex((x) => same(x, pattern))].classList.add('is-right');
        status.textContent = t(ok ? 'right' : 'wrong');
        if (ok) { const reward = await earnPracticePoints(2); after.append(practiceRewardLine(reward)); }
        after.append(button(t('next'), fresh, 'primary'));
      } }, view);
      return card;
    });
    return h('section', {},
      h('div', { class: 'actions' }, button(t('listen'), () => listenTo(null, status), 'primary')),
      status, h('div', { class: 'options' }, cards), after);
  }

  function build() {
    let draft = [];
    let checked = false;
    const status = h('p', { class: 'status', 'aria-live': 'polite' }, t('buildAsk'));
    const holder = h('div');
    const tray = h('div', { class: 'tray', dir: 'ltr' });
    const check = button(t('check'), async () => {
      checked = true;
      halt();
      const ok = same(draft, pattern);
      status.textContent = t(ok ? 'right' : 'wrong');
      holder.replaceChildren(strip(draft, look()));
      holder.firstChild.classList.add(ok ? 'is-right' : 'is-wrong');
      if (!ok) holder.append(h('div', { class: 'is-right' }, strip(pattern, look())));
      if (ok) { const reward = await earnPracticePoints(2); holder.append(practiceRewardLine(reward)); }
      check.disabled = true;
      clear.hidden = true;
      tray.replaceChildren(button(t('next'), fresh, 'primary'));
    }, 'primary');
    const clear = button(t('clear'), () => { draft = []; update(); });
    const undo = () => { draft.pop(); update(); };
    const bricks = palette(settings.level, settings.meter).map((id) => h('button', { type: 'button', class: 'brick', 'aria-label': cellName(id),
      onclick: () => { if (fits(draft, id, settings)) { draft.push(id); update(); } } }, cellBlock(id)));
    const back = button(t('undo'), undo);
    function update() {
      if (checked) return;
      holder.replaceChildren(strip(draft, look({ open: settings.bars })));
      check.disabled = !full(draft, settings);
      palette(settings.level, settings.meter).forEach((id, i) => { bricks[i].disabled = !fits(draft, id, settings); });
    }
    tray.append(...bricks);
    update();
    return h('section', {},
      h('div', { class: 'actions' }, button(t('listen'), () => listenTo(null, status), 'primary')),
      status, holder, tray,
      h('div', { class: 'actions' }, check, back, clear));
  }

  draw();
  return halt;
}
