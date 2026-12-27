// Mikrofonni 16 kHz mono qilib, 100 ms bo'laklarda beradi. TinyASR'ning web/index.html dagi usuli (GPL-3.0).
class Microphone extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / 16000;
    this.at = 0;
    this.lastRaw = 0;
    this.lastSmooth = 0;
    this.out = [];
  }

  process(inputs) {
    const raw = inputs[0][0];
    if (!raw) return true;
    const n = raw.length;
    const smooth = new Float32Array(n);
    for (let i = 0; i < n; i += 1) {
      const before = i > 0 ? raw[i - 1] : this.lastRaw;
      const after = i + 1 < n ? raw[i + 1] : raw[i];
      smooth[i] = this.ratio >= 2 ? (before + raw[i] + after) / 3 : raw[i];
    }
    let at = this.at;
    while (at < n - 1) {
      const k = Math.floor(at);
      const left = k < 0 ? this.lastSmooth : smooth[k];
      this.out.push(left + (smooth[k + 1] - left) * (at - k));
      at += this.ratio;
    }
    this.at = at - n;
    this.lastRaw = raw[n - 1];
    this.lastSmooth = smooth[n - 1];
    if (this.out.length >= 1600) {
      const samples = Float32Array.from(this.out);
      this.out = [];
      this.port.postMessage(samples, [samples.buffer]);
    }
    return true;
  }
}
registerProcessor('microphone', Microphone);
