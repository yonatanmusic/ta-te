import { t, store } from './i18n.js?v=22';
import { cellBlock, cellName, h, button, strip, choices, newFigures, meterSelect } from './ui.js';
import { fits, full } from './slots.js';
import { palette, LEVELS } from './rhythm.js';
import { play, audio } from './audio.js';

const session = {
  get() { try { return JSON.parse(sessionStorage.getItem('game')); } catch { return null; } },
  set(v) { try { v ? sessionStorage.setItem('game', JSON.stringify(v)) : sessionStorage.removeItem('game'); } catch { /* ignore */ } },
};

const setup = { teams: 2, level: 1, meter: '4/4', bars: 1, bpm: 70, rounds: 3, types: ['say', 'match', 'build'] };
const teamName = (i) => t(`team${i}`);

export function hostSetup(root) {
  const draw = (error) => {
    const toggle = (type) => {
      setup.types = setup.types.includes(type) ? setup.types.filter((x) => x !== type) : [...setup.types, type];
      draw();
    };
    root.replaceChildren(h('h1', {}, t('hostGame')),
      h('div', { class: 'form' },
        choices(t('teams'), [2, 3, 4].map((n) => [n, String(n)]), setup.teams, (v) => { setup.teams = v; draw(); }),
        choices(t('level'), LEVELS.map((n) => [n, String(n)]), setup.level, (v) => { setup.level = v; draw(); }),
        newFigures(setup.level, setup.meter),
        meterSelect(setup.meter, (v) => { setup.meter = v; draw(); }),
        choices(t('bars'), [1, 2].map((n) => [n, String(n)]), setup.bars, (v) => { setup.bars = v; draw(); }),
        choices(t('speed'), [[55, t('slow')], [70, t('medium')], [90, t('fast')]], setup.bpm, (v) => { setup.bpm = v; draw(); }),
        choices(t('rounds'), [2, 3, 5].map((n) => [n, String(n)]), setup.rounds, (v) => { setup.rounds = v; draw(); }),
        h('fieldset', { class: 'choices' }, h('legend', {}, t('roundTypes')),
          ['say', 'match', 'build'].map((x) => button(t(`${x}It`), () => toggle(x), 'chip', { 'aria-pressed': String(setup.types.includes(x)) }))),
        h('div', { class: 'actions' }, button(t('create'), create, 'primary', { disabled: !setup.types.length })),
        error && h('p', { class: 'error', role: 'alert' }, error)));
  };
  async function create() {
    audio();
    try {
      const res = await fetch('/api/rooms', { method: 'POST', body: JSON.stringify(setup) });
      if (!res.ok) throw new Error();
      const { code, token } = await res.json();
      session.set({ code, token, role: 'host' });
      location.hash = '#game';
    } catch { draw(t('failed')); }
  }
  draw();
}

export function joinSetup(root, code = '') {
  const codeInput = h('input', { inputmode: 'numeric', maxlength: 4, value: code, dir: 'ltr', autocomplete: 'off', required: true, pattern: '\\d{4}' });
  const nameInput = h('input', { maxlength: 16, value: store.get('name') || '', autocomplete: 'nickname', required: true });
  const error = h('p', { class: 'error', role: 'alert' });
  const form = h('form', { class: 'form', onsubmit: async (e) => {
    e.preventDefault();
    const name = nameInput.value.trim();
    const c = codeInput.value.trim();
    if (!name) return;
    audio();
    try {
      const res = await fetch(`/api/rooms/${c}`);
      if (res.status === 404) { error.textContent = t('noRoom'); return; }
      if (!res.ok) throw new Error();
      store.set('name', name);
      const token = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
      session.set({ code: c, token, role: 'player', name });
      location.hash = '#game';
    } catch { error.textContent = t('failed'); }
  } },
    h('label', {}, t('code'), codeInput),
    h('label', {}, t('yourName'), nameInput),
    h('div', { class: 'actions' }, h('button', { class: 'btn primary' }, t('join'))), error);
  root.replaceChildren(h('h1', {}, t('joinGame')), form);
}

// Live game screen for host and players. The server sends the whole picture each time.
export function game(root) {
  const me = session.get();
  if (!me) { location.hash = '#'; return () => {}; }
  let socket, state, closed = false, playing = null, retry = 0;
  let draft = [], draftStep = -1;
  const banner = h('p', { class: 'error', role: 'status' });
  const body = h('div');
  root.replaceChildren(banner, body);

  const send = (msg) => socket?.readyState === 1 && socket.send(JSON.stringify(msg));
  const stopSound = () => { playing?.stop(); playing = null; };
  const leave = () => { send({ type: 'leave' }); session.set(null); location.hash = '#'; };

  function connect() {
    const q = new URLSearchParams({ role: me.role, token: me.token, name: me.name || '' });
    socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/rooms/${me.code}/ws?${q}`);
    socket.onopen = () => { retry = 0; banner.textContent = ''; };
    socket.onmessage = (e) => {
      const next = JSON.parse(e.data);
      if (next.step !== state?.step || next.phase !== state?.phase) stopSound();
      state = next;
      if (state.step !== draftStep) { draft = []; draftStep = state.step; }
      if (!playing) draw();
    };
    socket.onclose = async () => {
      if (closed) return;
      banner.textContent = t('offline');
      try {
        const res = await fetch(`/api/rooms/${me.code}`);
        if (res.status === 404) { banner.textContent = t('noRoom'); session.set(null); return; }
      } catch { /* still offline */ }
      if (!closed) setTimeout(connect, Math.min(5000, 500 * 2 ** retry++));
    };
  }

  const scoreboard = () => h('ol', { class: 'scores' }, state.scores.map((points, i) =>
    h('li', { class: `team team-${i}` }, h('span', {}, teamName(i)), h('strong', {}, points))));

  const playButton = () => button(t('playRhythm'), () => {
    stopSound();
    const view = body.querySelector('.stage .strip');
    playing = play(state.pattern, { meter: state.meter, bpm: state.bpm, onNote: (n) => view?.light(n), onEnd: () => { playing = null; draw(); } });
  }, 'primary');

  function lobby() {
    const roster = h('div', { class: 'roster' }, state.scores.map((_, i) =>
      h('div', { class: `team team-${i}` }, h('h2', {}, teamName(i)),
        h('ul', {}, state.players.filter((p) => p.team === i).map((p) => h('li', {}, p.name))))));
    if (me.role === 'player') {
      return [h('h1', {}, t('youAreIn')), h('p', { class: `badge team-${state.you.team}` }, teamName(state.you.team)),
        roster, button(t('leave'), leave, 'quiet')];
    }
    const link = `${location.origin}/#join/${me.code}`;
    const code = h('div', { class: 'qr' });
    new Promise((done, fail) => {
      if (window.qrcode) return done();
      const s = document.createElement('script');
      s.src = '/js/vendor/qrcode.js';
      s.onload = done; s.onerror = fail;
      document.head.append(s);
    }).then(() => {
      const qr = window.qrcode(0, 'M');
      qr.addData(link); qr.make();
      code.innerHTML = qr.createSvgTag({ scalable: true, margin: 2 });
    }).catch(() => {});
    return [h('div', { class: 'invite' },
      h('div', {}, h('p', {}, t('code')), h('p', { class: 'code', dir: 'ltr' }, me.code), h('p', {}, t('joinAt')),
        h('p', { class: 'link', dir: 'ltr' }, location.host)), code),
      h('h2', {}, state.players.length ? '' : t('waiting')), roster,
      h('div', { class: 'actions' },
        button(t('startGame'), () => send({ type: 'start' }), 'primary', { disabled: !state.players.length }),
        button(t('endGame'), leave, 'quiet'))];
  }

  function round() {
    const host = me.role === 'host';
    const reveal = state.phase === 'reveal';
    const out = [h('p', { class: 'round' }, t('round', { a: state.round, b: state.rounds }), ' ', h('strong', {}, t(`${state.kind}It`)))];
    if (state.kind === 'say') {
      const mine = !host && state.you.team === state.turn;
      out.push(h('h1', { class: `badge team-${state.turn}` }, t('turnOf', { team: teamName(state.turn) })),
        h('div', { class: 'stage' }, strip(state.pattern, { meter: state.meter })),
        h('p', {}, host ? '' : t(mine ? 'sayTogether' : 'watch')));
      if (host && !reveal) {
        out.push(h('div', { class: 'actions' }, playButton()), h('h2', {}, t('judge')),
          h('div', { class: 'actions' }, [0, 50, 100, 150].map((n) =>
            button(`${t(`j${n}`)} +${n}`, () => send({ type: 'judge', points: n })))));
      }
    } else if (host) {
      // The host screen is shared with the class, so the answer stays hidden.
      out.push(h('h1', {}, t(state.kind === 'match' ? 'pickOne' : 'buildAsk')));
      if (reveal) out.push(h('div', { class: 'stage is-right' }, strip(state.pattern, { meter: state.meter })));
      else out.push(h('div', { class: 'actions' }, playButton()),
        h('p', { class: 'status' }, t('answered', { a: state.answered, b: state.players.length })),
        h('div', { class: 'actions' }, button(t('reveal'), () => send({ type: 'reveal' }))));
    } else if (reveal) {
      out.push(h('h1', {}, t(state.you.correct ? 'correct' : 'incorrect')),
        h('p', { class: 'code' }, `+${state.you.gain}`),
        h('div', { class: 'stage is-right' }, strip(state.pattern, { meter: state.meter })));
    } else if (state.you.answered) {
      out.push(h('h1', {}, t('sent')), h('p', {}, t('answered', { a: state.answered, b: state.players.length })));
    } else if (state.kind === 'match') {
      out.push(h('h1', {}, t('pickOne')), h('p', {}, t('listenHost')),
        h('div', { class: 'options' }, state.options.map((o, i) =>
          h('button', { type: 'button', class: 'option', onclick: () => send({ type: 'answer', step: state.step, choice: i }) }, strip(o, { meter: state.meter, small: true })))));
    } else {
      out.push(h('h1', {}, t('buildAsk')), h('p', {}, t('listenHost')),
        strip(draft, { meter: state.meter, open: state.bars }),
        h('div', { class: 'tray', dir: 'ltr' }, palette(state.level, state.meter).map((id) =>
          h('button', { type: 'button', class: 'brick', 'aria-label': cellName(id), disabled: !fits(draft, id, state),
            onclick: () => { draft.push(id); draw(); } }, cellBlock(id)))),
        h('div', { class: 'actions' },
          button(t('send'), () => send({ type: 'answer', step: state.step, pattern: draft }), 'primary', { disabled: !full(draft, state) }),
          button(t('undo'), () => { draft.pop(); draw(); }),
          button(t('clear'), () => { draft = []; draw(); })));
    }
    if (reveal) {
      out.push(scoreboard());
      if (host) out.push(h('div', { class: 'actions' }, button(t('nextRound'), () => send({ type: 'next' }), 'primary')));
    }
    out.push(button(t(host ? 'endGame' : 'leave'), host ? () => send({ type: 'end' }) : leave, 'quiet'));
    return out;
  }

  function done() {
    const top = Math.max(...state.scores);
    const winners = state.scores.map((s, i) => [s, i]).filter(([s]) => s === top);
    return [h('h1', { class: 'winner' }, winners.length > 1 ? t('tie') : t('winner', { team: teamName(winners[0][1]) })),
      scoreboard(), h('div', { class: 'actions' }, button(t(me.role === 'host' ? 'newGame' : 'home'), () => {
        session.set(null); location.hash = me.role === 'host' ? '#host' : '#';
      }, 'primary'))];
  }

  function draw() {
    if (!state) return;
    const view = { lobby, question: round, reveal: round, done }[state.phase]();
    body.replaceChildren(...view.filter(Boolean));
  }

  connect();
  return () => { closed = true; stopSound(); socket?.close(); };
}
