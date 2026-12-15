import test from 'node:test';
import assert from 'node:assert/strict';
import { detectOnsets } from '../public/js/listen.js';

// Approximate the meter's short-time energy output. Each pulse is a
// syllable-shaped rise and fall; amplitudes deliberately alternate.
function syllableFrames(pulses, { duration = 1.5, hop = 0.006, floor = 0.0015 } = {}) {
  const frames = [];
  for (let i = 0; i <= duration / hop; i++) {
    const t = i * hop;
    const voice = pulses.reduce((level, [start, end, amplitude]) => {
      const centre = (start + end) / 2;
      const half = (end - start) / 2;
      return Math.max(level, amplitude * Math.max(0, 1 - Math.abs(t - centre) / half));
    }, 0);
    const variation = 1 + 0.06 * Math.sin(i * 7.31) + 0.03 * Math.sin(i * 2.17);
    frames.push({ t, e: floor * variation + voice });
  }
  return frames;
}

test('microphone detector recognises quiet sixteenth-note syllables between louder ones', () => {
  const starts = [0.30, 0.41, 0.52, 0.63];
  const pulses = starts.map((start, i) => [
    start, start + 0.072, i % 2 === 0 ? 0.006 : 0.040,
  ]);
  const found = detectOnsets(syllableFrames(pulses));
  assert.equal(found.length, starts.length, `expected four alternating loudness onsets, got ${found}`);
  found.forEach((time, i) => {
    assert.ok(Math.abs(time - starts[i]) < 0.035,
      `syllable ${i + 1} onset was ${time}, expected near ${starts[i]}`);
  });
});

test('microphone detector anchors a quiet consonant onset before its louder vowel', () => {
  // A soft onset (e.g. an /f/-like beginning) is followed by the louder
  // voiced part of the same syllable. The onset should not drift to the vowel.
  const pulses = [
    [0.40, 0.45, 0.006],
    [0.45, 0.55, 0.035],
    [0.90, 0.95, 0.006],
    [0.95, 1.05, 0.035],
  ];
  const found = detectOnsets(syllableFrames(pulses, { duration: 1.3 }));
  assert.equal(found.length, 2, `expected two syllables, got ${found}`);
  assert.ok(Math.abs(found[0] - 0.40) < 0.035, `first onset drifted to ${found[0]}`);
  assert.ok(Math.abs(found[1] - 0.90) < 0.035, `second onset drifted to ${found[1]}`);
});
