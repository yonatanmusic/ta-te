// Runs on the audio thread and reports loudness about every 6 ms.
class Meter extends AudioWorkletProcessor {
  constructor() { super(); this.sum = 0; this.n = 0; this.prev = 0; }
  process(inputs) {
    const data = inputs[0][0];
    if (!data) return true;
    for (const x of data) {
      // Mix in the change between samples so soft consonants like "f" show up.
      const d = x - this.prev;
      this.prev = x;
      this.sum += x * x + d * d * 2;
      if (++this.n === 256) {
        this.port.postMessage({ t: currentTime, e: Math.sqrt(this.sum / 256) });
        this.sum = 0; this.n = 0;
      }
    }
    return true;
  }
}
registerProcessor('meter', Meter);
