// Synthesized sound: engine hum, drift screech, item chimes, countdown
// beeps and a little victory jingle — all WebAudio oscillators, no files.
export class SoundBank {
  constructor() { this.ctx = null; this.muted = false; this.engineOsc = null; this.engineGain = null; }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.engineOsc = this.ctx.createOscillator(); this.engineOsc.type = 'sawtooth';
    this.engineFilter = this.ctx.createBiquadFilter(); this.engineFilter.type = 'lowpass'; this.engineFilter.frequency.value = 700;
    this.engineGain = this.ctx.createGain(); this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter).connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
  }
  setEngine(speedFrac, drifting, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const target = this.muted || !racing ? 0 : 0.035 + speedFrac * 0.05;
    this.engineGain.gain.setTargetAtTime(target, t, 0.08);
    this.engineOsc.frequency.setTargetAtTime(70 + speedFrac * 190 + (drifting ? 26 : 0), t, 0.06);
  }
  tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.master); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  noise(dur, vol = 0.12, freq = 900) {
    if (!this.ctx || this.muted) return;
    const n = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let s = 1234567;
    for (let i = 0; i < n; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; data[i] = (s / 0x40000000 - 1) * (1 - i / n); }
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(f).connect(g).connect(this.master); src.start();
  }
  beep(final) { this.tone(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.12); }
  pickup() { this.tone(660, 0.09, 'sine', 0.14); this.tone(990, 0.12, 'sine', 0.14, null, 0.07); }
  coin() { this.tone(1320, 0.07, 'triangle', 0.1); this.tone(1760, 0.1, 'triangle', 0.08, null, 0.05); }
  boost() { this.noise(0.35, 0.14, 1400); this.tone(300, 0.35, 'sawtooth', 0.06, 900); }
  hit() { this.noise(0.25, 0.18, 400); this.tone(180, 0.3, 'square', 0.1, 60); }
  spin() { this.tone(700, 0.5, 'triangle', 0.12, 140); }
  shieldPop() { this.tone(520, 0.2, 'sine', 0.14, 1040); }
  lap() { this.tone(784, 0.12, 'triangle', 0.14); this.tone(1047, 0.18, 'triangle', 0.14, null, 0.1); }
  fanfare() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.15, null, i * 0.14)); }
  click() { this.tone(880, 0.05, 'sine', 0.08); }
}
