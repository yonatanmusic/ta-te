import { noteList, METERS, CELLS, barTicks } from './rhythm.js';

let ctx;
export function audio() {
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state !== 'running') ctx.resume();
  return ctx;
}

function blip(at, freq, gain, length, type = 'sine') {
  const c = audio();
  const osc = c.createOscillator();
  const vol = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq * 1.6, at);
  osc.frequency.exponentialRampToValueAtTime(freq, at + 0.03);
  vol.gain.setValueAtTime(0.0001, at);
  vol.gain.exponentialRampToValueAtTime(gain, at + 0.005);
  vol.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(vol).connect(c.destination);
  osc.start(at);
  osc.stop(at + length + 0.02);
  return osc;
}

// Rhythm notes need a sustained body, not the short click-style decay used by blips.
function noteTone(at, freq, gain, duration, type = 'triangle') {
  const c = audio();
  const osc = c.createOscillator();
  const vol = c.createGain();
  const attack = Math.min(0.008, duration * 0.2);
  const release = Math.min(0.055, duration * 0.2);
  const releaseAt = Math.max(at + attack, at + duration - release);
  osc.type = type;
  osc.frequency.setValueAtTime(freq * 1.6, at);
  osc.frequency.exponentialRampToValueAtTime(freq, at + Math.min(0.03, duration * 0.5));
  vol.gain.setValueAtTime(0.0001, at);
  vol.gain.exponentialRampToValueAtTime(gain, at + attack);
  vol.gain.setValueAtTime(gain, releaseAt);
  vol.gain.exponentialRampToValueAtTime(0.0001, at + duration);
  osc.connect(vol).connect(c.destination);
  osc.start(at);
  osc.stop(at + duration + 0.02);
  return osc;
}

export const tapSound = () => blip(audio().currentTime, 420, 0.3, 0.09, 'triangle');

// A count-in, then the rhythm. With sound off, only the picture moves.
export function play(pattern, { meter = '4/4', bpm = 70, sound = true, onCount, onNote, onEnd } = {}) {
  const c = audio();
  const { groups, pool } = METERS[meter];
  // The speed counts the main beat: a dotted quarter in 6/8, a quarter elsewhere.
  const tickTime = 60 / bpm / (pool === 'compound' ? 18 : 12);
  const bar = barTicks(meter);
  const starts = groups.map((_, i) => groups.slice(0, i).reduce((a, b) => a + b, 0));
  const countBars = groups.length < 3 ? 2 : 1; // at least three clicks
  const counts = Array.from({ length: countBars }, (_, b) => starts.map((s) => b * bar + s)).flat();
  const first = c.currentTime + 0.15;
  const start = first + countBars * bar * tickTime;
  const notes = noteList(pattern);
  const total = pattern.reduce((n, id) => n + CELLS[id].len, 0);
  const end = start + total * tickTime;
  const sources = counts.map((at, i) => blip(first + at * tickTime, i % groups.length ? 1100 : 1500, 0.18, 0.05));
  if (sound) {
    for (let b = 0; b < total; b += bar) starts.forEach((s) => sources.push(blip(start + (b + s) * tickTime, 90, 0.5, 0.12)));
    notes.filter((n) => n.sound).forEach((n) => sources.push(
      noteTone(start + n.at * tickTime, 480, 0.4, Math.max(0.045, n.sound * tickTime), 'triangle')));
  }
  let frame, count = -1, index = -1, stopped = false;
  const tick = () => {
    if (stopped) return;
    const now = c.currentTime;
    let k = -1;
    while (k + 1 < counts.length && first + counts[k + 1] * tickTime <= now) k++;
    if (now >= start) k = counts.length;
    if (k !== count && k >= 0) { count = k; onCount?.(k < counts.length ? (k % groups.length) + 1 : 0); }
    let i = index;
    while (notes[i + 1] && start + notes[i + 1].at * tickTime <= now) i++;
    if (i !== index) { index = i; onNote?.(notes[i], i); }
    if (now >= end + 0.35) { stopped = true; onEnd?.(); return; }
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return {
    start, end,
    expected: notes.filter((n) => n.sound).map((n) => start + n.at * tickTime),
    stop() {
      stopped = true;
      cancelAnimationFrame(frame);
      sources.forEach((s) => { try { s.stop(); } catch { /* already done */ } });
    },
  };
}

// Microphone: loudness frames for scoring, plus a recording to listen back to.
export async function openMic(onLevel) {
  const c = audio();
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false },
  });
  try {
    await (c.moduleLoaded ??= c.audioWorklet.addModule('/js/meter-worklet.js'));
    const source = c.createMediaStreamSource(stream);
    const meter = new AudioWorkletNode(c, 'meter');
    const frames = [];
    meter.port.onmessage = (e) => { frames.push(e.data); onLevel?.(e.data.e); };
    const mute = c.createGain();
    mute.gain.value = 0;
    source.connect(meter).connect(mute).connect(c.destination);
    const chunks = [];
    let recorder;
    if (window.MediaRecorder) {
      const preferredType = ['audio/webm;codecs=opus', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4']
        .find((type) => MediaRecorder.isTypeSupported?.(type));
      const options = { audioBitsPerSecond: 32000 };
      if (preferredType) options.mimeType = preferredType;
      try { recorder = new MediaRecorder(stream, options); }
      catch { recorder = new MediaRecorder(stream); }
      recorder.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
      recorder.start();
    }
    const release = () => {
      source.disconnect(); meter.disconnect();
      stream.getTracks().forEach((t) => t.stop());
    };
    return {
      async finish() {
        if (recorder?.state === 'recording') {
          await new Promise((done) => { recorder.onstop = done; recorder.stop(); });
        }
        release();
        const blob = chunks.length
          ? new Blob(chunks, { type: recorder.mimeType || chunks[0]?.type || 'audio/webm' }) : null;
        const url = blob ? URL.createObjectURL(blob) : null;
        return { frames, url, blob };
      },
      cancel() { if (recorder?.state === 'recording') recorder.stop(); release(); },
    };
  } catch (error) {
    stream.getTracks().forEach((t) => t.stop());
    throw error;
  }
}
