import test from 'node:test';
import assert from 'node:assert/strict';
import { detectOnsets } from '../public/js/listen.js';

// Generate deterministic, speech-shaped audio and pass it through the same
// 256-sample energy calculation used by meter-worklet.js. This is an acoustic
// model, not a substitute for recordings from real speakers and microphones.
function speechFrames({
  starts = [0.30, 0.41, 0.52, 0.63],
  duration = 1.2,
  sampleRate = 48000,
  gain = 1,
  noise = 0.001,
  fricativeAmplitude = 0.012,
  burstAmplitude = 0.35,
  vowelAmplitude = 0.075,
} = {}) {
  const samples = new Float32Array(Math.floor(sampleRate * duration));
  let seed = 1234567;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 4294967296) * 2 - 1;
  };
  for (let i = 0; i < samples.length; i++) samples[i] = random() * noise * gain;

  starts.forEach((start, index) => {
    const isFricative = index % 2 === 0;
    const consonantDuration = isFricative ? 0.045 : 0.009;
    const consonantEnd = start + consonantDuration;
    const vowelEnd = consonantEnd + 0.055;
    const amplitude = (isFricative ? fricativeAmplitude : burstAmplitude) * gain;

    // /f/-like broadband frication is quiet but sustained; /t/-like release
    // is a much louder, short broadband burst.
    for (let i = Math.floor(start * sampleRate); i < Math.floor(consonantEnd * sampleRate); i++) {
      const time = i / sampleRate - start;
      const envelope = Math.max(0, Math.min(1, time / 0.006, (consonantEnd - i / sampleRate) / 0.006));
      samples[i] += random() * amplitude * envelope;
    }

    // A voiced vowel follows each consonant, with a stronger periodic signal.
    for (let i = Math.floor(consonantEnd * sampleRate); i < Math.floor(vowelEnd * sampleRate); i++) {
      const time = i / sampleRate;
      const envelope = Math.max(0, Math.min(1, (time - consonantEnd) / 0.008, (vowelEnd - time) / 0.008));
      samples[i] += vowelAmplitude * gain * envelope * (
        0.65 * Math.sin(2 * Math.PI * 150 * time) +
        0.23 * Math.sin(2 * Math.PI * 300 * time) +
        0.12 * Math.sin(2 * Math.PI * 450 * time)
      );
    }
  });

  const frames = [];
  let previous = 0;
  for (let offset = 0; offset + 256 <= samples.length; offset += 256) {
    let energy = 0;
    for (let j = 0; j < 256; j++) {
      const sample = samples[offset + j];
      const difference = sample - previous;
      previous = sample;
      energy += sample * sample + difference * difference * 2;
    }
    frames.push({ t: offset / sampleRate, e: Math.sqrt(energy / 256) });
  }
  return frames;
}

test('detects soft /f/-like frication between much louder /t/-like bursts', () => {
  const expected = [0.30, 0.41, 0.52, 0.63];
  const found = detectOnsets(speechFrames({ starts: expected }));
  assert.equal(found.length, expected.length, `expected four syllable onsets, got ${found}`);
  found.forEach((time, index) => {
    assert.ok(Math.abs(time - expected[index]) <= 0.025,
      `syllable ${index + 1} onset was ${time}, expected near ${expected[index]}`);
  });
});

test('keeps the onset at the quiet fricative rather than shifting it to the vowel', () => {
  const expected = 0.40;
  const found = detectOnsets(speechFrames({ starts: [expected], duration: 0.9 }));
  assert.equal(found.length, 1, `expected one syllable, got ${found}`);
  assert.ok(Math.abs(found[0] - expected) <= 0.025,
    `detected onset ${found[0]} drifted away from the fricative at ${expected}`);
});

test('retains quiet-fricative detection at a lower microphone input level', () => {
  const expected = [0.30, 0.41, 0.52, 0.63];
  const found = detectOnsets(speechFrames({ starts: expected, gain: 0.65 }));
  assert.equal(found.length, expected.length, `expected four quieter syllables, got ${found}`);
  found.forEach((time, index) => {
    assert.ok(Math.abs(time - expected[index]) <= 0.03);
  });
});

test('does not turn a brief isolated click into a spoken syllable', () => {
  const sampleRate = 48000;
  const samples = new Float32Array(sampleRate);
  let seed = 98765;
  for (let i = 0; i < samples.length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    samples[i] = ((seed / 4294967296) * 2 - 1) * 0.0008;
  }
  samples[12000] = 0.9;
  const frames = [];
  let previous = 0;
  for (let offset = 0; offset + 256 <= samples.length; offset += 256) {
    let energy = 0;
    for (let j = 0; j < 256; j++) {
      const sample = samples[offset + j];
      const difference = sample - previous;
      previous = sample;
      energy += sample * sample + difference * difference * 2;
    }
    frames.push({ t: offset / sampleRate, e: Math.sqrt(energy / 256) });
  }
  assert.deepEqual(detectOnsets(frames), []);
});
