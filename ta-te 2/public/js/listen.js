// Turns microphone loudness into syllable start times, then compares them
// with the rhythm. Only timing is judged, not which syllable was said.

export function detectOnsets(frames) {
  if (frames.length < 20) return [];

  const raw = frames.map((f) => Math.max(0, f.e));
  const e = raw.map((value, i) =>
    (value + (raw[i - 1] ?? value) + (raw[i + 1] ?? value)) / 3);
  const sorted = [...e].sort((a, b) => a - b);
  const floor = sorted[Math.floor(sorted.length * 0.2)];
  const peak = sorted[Math.floor(sorted.length * 0.98)];
  if (peak < 0.004 || peak < floor * 1.6) return []; // silence or energy too close to the noise floor

  // A single click or bump can be loud, but usually lasts only one or two
  // microphone frames. Require a short run of real input energy as well as
  // a clear rise above the take's background level.
  // Do not scale every onset against the loudest consonant in the take. A
  // sharp /t/ burst can otherwise raise the threshold enough to hide a softer
  // but sustained /f/ fricative. Use the take's noise floor instead.
  const threshold = Math.max(floor * 1.35, floor + 0.0015, 0.003);
  const hop = (frames.at(-1).t - frames[0].t) / (frames.length - 1);
  const back = Math.max(2, Math.round(0.08 / hop));
  const sustainFrames = Math.max(6, Math.round(0.07 / hop));
  const sustainFloor = Math.max(floor * 1.2, floor + 0.0008);
  const requiredActive = Math.ceil(sustainFrames * 0.7);
  const onsets = [];
  // Stage 23 uses 32nd-note onsets as close as ~104 ms apart at its
  // fastest tempo. Keep enough separation to reject repeated peaks within
  // one spoken syllable, without suppressing the next legitimate 32nd note.
  const minOnsetGap = 0.09;
  let last = -Infinity;

  for (let i = 1; i < e.length - 1; i++) {
    if (e[i] <= threshold || e[i] < e[i - 1] || e[i] < e[i + 1]) continue;
    const dip = Math.min(...e.slice(Math.max(0, i - back), i));
    if (e[i] <= dip * 1.6 || frames[i].t - last <= minOnsetGap) continue;

    const end = Math.min(raw.length, i + sustainFrames);
    let active = 0;
    for (let j = i; j < end; j++) if (raw[j] > sustainFloor) active++;
    if (active < requiredActive) continue;

    // Report the first threshold crossing, not the later loudest frame. This
    // keeps a soft consonant's onset from drifting toward its vowel.
    let onsetIndex = i;
    const onsetLookback = Math.max(2, Math.round(0.03 / hop));
    for (let j = Math.max(1, i - onsetLookback); j <= i - 2; j++) {
      // Require a short run above threshold so a slow noise-floor fluctuation
      // cannot pull the onset backwards ahead of the actual consonant.
      if (e[j] > threshold && e[j - 1] <= threshold && e[j + 1] > threshold && e[j + 2] > threshold) {
        onsetIndex = j;
        break;
      }
    }
    const onsetTime = frames[onsetIndex].t;
    if (onsetTime - last <= minOnsetGap) continue;
    onsets.push(onsetTime);
    last = onsetTime;
  }
  return onsets;
}

// expected and heard are times in seconds.
export function score(expected, heard, lag = null) {
  // Phones add a fixed delay to sound in and picture out. Try a range of
  // shifts and keep the one that explains the take best.
  // Fast notes sit close together, so the allowed error shrinks with them.
  const gap = Math.min(...expected.slice(1).map((t, i) => t - expected[i]), 1);
  const close = Math.min(0.19, Math.max(0.09, gap * 0.65));
  let best = null;
  const centre = lag ?? 0.06;
  const reach = lag === null ? [-0.16, 0.24] : [-0.05, 0.05];
  for (let shift = centre + reach[0]; shift <= centre + reach[1] + 0.001; shift += 0.01) {
    const r = match(expected, heard.map((t) => t - shift), close);
    const value = r.points - Math.abs(shift - centre) * 0.2;
    if (!best || value > best.value) best = { ...r, value };
  }
  const hits = best.results.reduce((n, r) =>
    n + (r.status === 'good' ? 1 : r.status === 'missed' ? 0 : 0.6), 0);
  const ratio = expected.length ? Math.max(0, hits - best.extra * 0.35) / expected.length : 0;
  const stars = ratio >= 0.85 ? 3 : ratio >= 0.6 ? 2 : ratio >= 0.35 ? 1 : 0;
  return { results: best.results, extra: best.extra, stars };
}

function match(expected, heard, close) {
  const used = new Set();
  let points = 0;
  const results = expected.map((want) => {
    let found = -1;
    heard.forEach((t, i) => {
      if (used.has(i) || Math.abs(t - want) > close) return;
      if (found < 0 || Math.abs(t - want) < Math.abs(heard[found] - want)) found = i;
    });
    if (found < 0) return { status: 'missed' };
    used.add(found);
    const d = heard[found] - want;
    points += 1 - Math.abs(d) / close / 2;
    return { status: Math.abs(d) <= close * 0.6 ? 'good' : d < 0 ? 'early' : 'late' };
  });
  return { results, extra: heard.length - used.size, points };
}
