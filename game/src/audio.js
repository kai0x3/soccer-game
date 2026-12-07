// audio.js — every sound is synthesised with WebAudio: no audio files,
// nothing to load. A soft crowd bed runs under the match, and the crowd
// swells when the ball crosses the line.

export class SoundBank {
  constructor() {
    this.context = null;
    this.muted = false;
    this.crowdGain = null;
  }

  ensureContext() {
    if (this.context) {
      if (this.context.state === 'suspended') this.context.resume();
      return true;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    this.context = new AudioCtor();
    this.master = this.context.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.context.destination);
    return true;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  tone(freqFrom, freqTo, seconds, type, volume, when = 0) {
    if (!this.ensureContext() || this.muted) return;
    const t0 = this.context.currentTime + when;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqTo), t0 + seconds);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  noiseBurst(seconds, volume, filterFreq, when = 0) {
    if (!this.ensureContext() || this.muted) return;
    const t0 = this.context.currentTime + when;
    const length = Math.max(1, Math.floor(this.context.sampleRate * seconds));
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = this.context.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(this.master);
    source.start(t0);
  }

  kick(power = 0.5) {
    this.noiseBurst(0.08, 0.25 + power * 0.3, 500);
    this.tone(120, 45, 0.09, 'sine', 0.3);
  }

  whistle(times = 1) {
    for (let i = 0; i < times; i++) {
      this.tone(2350, 2100, 0.16, 'square', 0.06, i * 0.22);
      this.tone(2480, 2200, 0.16, 'square', 0.05, i * 0.22);
    }
  }

  longWhistle() {
    this.tone(2350, 2000, 0.7, 'square', 0.07);
    this.tone(2480, 2150, 0.7, 'square', 0.05);
  }

  uiClick() {
    this.tone(660, 520, 0.06, 'triangle', 0.15);
  }

  startCrowd() {
    if (!this.ensureContext() || this.crowdGain) return;
    const length = this.context.sampleRate * 2;
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03; // brownish murmur
      data[i] = last * 3.2;
    }
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    this.crowdGain = this.context.createGain();
    this.crowdGain.gain.value = 0.05;
    source.connect(filter).connect(this.crowdGain).connect(this.master);
    source.start();
  }

  crowdCheer() {
    if (!this.ensureContext() || !this.crowdGain || this.muted) return;
    const now = this.context.currentTime;
    this.crowdGain.gain.cancelScheduledValues(now);
    this.crowdGain.gain.setValueAtTime(this.crowdGain.gain.value, now);
    this.crowdGain.gain.linearRampToValueAtTime(0.34, now + 0.25);
    this.crowdGain.gain.exponentialRampToValueAtTime(0.05, now + 3.4);
    this.noiseBurst(1.4, 0.12, 1800);
  }

  crowdGroan() {
    if (!this.ensureContext() || !this.crowdGain || this.muted) return;
    const now = this.context.currentTime;
    this.crowdGain.gain.cancelScheduledValues(now);
    this.crowdGain.gain.setValueAtTime(this.crowdGain.gain.value, now);
    this.crowdGain.gain.linearRampToValueAtTime(0.16, now + 0.2);
    this.crowdGain.gain.exponentialRampToValueAtTime(0.05, now + 1.6);
    this.tone(300, 160, 0.8, 'sine', 0.05);
  }
}
