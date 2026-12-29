// Synthesized rink sound with WebAudio — no audio files, no network.
// Granite on pebbled ice, the clack of a takeout, brush swish and a soft
// arena chime for a scored end. Everything is generated from oscillators
// and filtered noise, and stays silent until the first user gesture.

export class RinkAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.slideGain = null;
    this.sweepGain = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.ctx = new AudioCtor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(this.ctx.destination);
    this.slideGain = this.noiseLoop(420, 0.7);
    this.sweepGain = this.noiseLoop(2400, 0.5);
  }

  noiseLoop(filterFreq, q) {
    const length = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = q;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(this.master);
    source.start();
    return gain;
  }

  setSlide(level) {
    if (!this.ctx || this.muted) level = 0;
    if (this.slideGain) {
      this.slideGain.gain.setTargetAtTime(Math.min(0.16, level), this.ctx.currentTime, 0.08);
    }
  }

  setSweep(level) {
    if (!this.ctx || this.muted) level = 0;
    if (this.sweepGain) {
      this.sweepGain.gain.setTargetAtTime(Math.min(0.12, level), this.ctx.currentTime, 0.05);
    }
  }

  clack(strength) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1900 + strength * 900, now);
    osc.frequency.exponentialRampToValueAtTime(700, now + 0.07);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.05 + strength * 0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  release() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(120, now + 0.16);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  chime(good) {
    if (!this.ctx || this.muted) return;
    const notes = good ? [523.25, 659.25, 783.99] : [392, 329.63, 261.63];
    notes.forEach((freq, i) => {
      const start = this.ctx.currentTime + i * 0.13;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.7);
      osc.connect(gain).connect(this.master);
      osc.start(start);
      osc.stop(start + 0.75);
    });
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) { this.setSlide(0); this.setSweep(0); }
    return this.muted;
  }
}
