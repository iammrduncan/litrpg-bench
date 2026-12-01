// Procedural Web Audio for the Belfry: inharmonic bell tolls (with the
// beating of a cracked bell), restorer's taps, gold-seam shimmer, lacquer
// binds, rolls, hits, and a quiet miyako-bushi ambience. No audio files.

export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.ambienceOn = false;
    this._noise = null;
  }

  /** Must be called from a user gesture (the Start click). */
  init(fromGesture = true) {
    if (this.ctx) { if (fromGesture) this.ctx.resume?.(); return; }
    if (!fromGesture) return; // never create a context outside a user gesture
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
    } catch { this.ctx = null; return; }
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.55;
    // gentle bus compression so tolls + hits never clip
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 18; comp.ratio.value = 4;
    comp.attack.value = 0.004; comp.release.value = 0.25;
    this.master.connect(comp).connect(ctx.destination);
    // shared reverb (synthetic impulse) for the stone belfry
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this._impulse(3.2, 2.6);
    this.revSend = ctx.createGain();
    this.revSend.gain.value = 0.35;
    this.revSend.connect(this.reverb).connect(this.master);
    // white noise buffer
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this._noise = buf;
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.55, this.ctx.currentTime, 0.05);
  }

  _impulse(seconds, decay) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  _out(gain = 1, wet = 0.3) {
    const g = this.ctx.createGain();
    g.gain.value = gain;
    g.connect(this.master);
    if (wet > 0) {
      const s = this.ctx.createGain();
      s.gain.value = wet;
      g.connect(s).connect(this.revSend);
    }
    return g;
  }

  _partial(dest, freq, amp, decay, t0, type = 'sine', detune = 0) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(amp, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);
    o.connect(g).connect(dest);
    o.start(t0);
    o.stop(t0 + decay + 0.05);
  }

  _noiseBurst(dest, { t0, dur = 0.08, freq = 2000, q = 1, amp = 0.4, type = 'bandpass', sweepTo = null }) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this._noise;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(amp, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(dest);
    src.start(t0, Math.random() * 1.5);
    src.stop(t0 + dur + 0.02);
  }

  get ok() { return !!this.ctx && !this.muted && this.ctx.state === 'running'; }

  /** A church-bell strike: hum, prime, tierce, quint, nominal + upper partials.
   *  `crack` (0..1) adds near-unison detuned partials so the note beats/buzzes. */
  toll(base = 73, { amp = 0.5, crack = 0.6, length = 1 } = {}) {
    if (!this.ok) return;
    const t0 = this.ctx.currentTime + 0.01;
    const out = this._out(amp, 0.55);
    const ratios = [0.5, 1, 1.183, 1.506, 2.0, 2.514, 2.662, 3.011, 4.166, 5.433];
    const amps = [0.45, 0.6, 0.42, 0.22, 0.38, 0.16, 0.12, 0.10, 0.07, 0.05];
    const decs = [6.0, 4.2, 3.4, 2.4, 2.6, 1.6, 1.3, 1.1, 0.8, 0.6];
    ratios.forEach((r, i) => {
      this._partial(out, base * r, amps[i], decs[i] * length, t0);
      if (crack > 0 && i < 6) this._partial(out, base * r, amps[i] * crack * 0.55, decs[i] * 0.6 * length, t0, 'sine', 9 + i * 4);
    });
    this._noiseBurst(out, { t0, dur: 0.12, freq: 900, q: 0.7, amp: 0.6 });
    this._noiseBurst(out, { t0, dur: 0.35, freq: 180, q: 0.8, amp: 0.5, type: 'lowpass' });
  }

  /** Restorer's hammer tap. On bronze it rings; on hide it thuds. */
  tap(onMetal = true, hairline = false) {
    if (!this.ok) return;
    const t0 = this.ctx.currentTime + 0.005;
    const out = this._out(0.45, 0.25);
    if (onMetal) {
      const f = hairline ? 1480 : 1180;
      [1, 2.76, 5.4, 8.9].forEach((r, i) => this._partial(out, f * r, 0.22 / (i + 1), 0.35 - i * 0.06, t0, 'sine', (Math.random() - 0.5) * 20));
      if (hairline) this._partial(out, 523.25, 0.18, 0.5, t0, 'triangle'); // the "dull note" you listen for
    } else {
      this._partial(out, 220, 0.3, 0.12, t0, 'triangle');
    }
    this._noiseBurst(out, { t0, dur: 0.04, freq: 4200, q: 1.4, amp: 0.5 });
  }

  whiff() {
    if (!this.ok) return;
    const t0 = this.ctx.currentTime;
    this._noiseBurst(this._out(0.25, 0.1), { t0, dur: 0.16, freq: 900, q: 0.8, amp: 0.35, sweepTo: 2800 });
  }

  /** Gold Seam: a lacquer "thock" then a rising shimmer of gold. */
  seam() {
    if (!this.ok) return;
    const t0 = this.ctx.currentTime + 0.005;
    const out = this._out(0.5, 0.45);
    this._partial(out, 110, 0.5, 0.3, t0, 'sine');
    this._noiseBurst(out, { t0, dur: 0.06, freq: 700, q: 2, amp: 0.5 });
    const scale = [1046.5, 1174.7, 1568.0, 1760.0, 2093.0, 2349.3, 3136.0]; // pentatonic shimmer
    scale.forEach((f, i) => this._partial(out, f, 0.12, 1.1 - i * 0.08, t0 + 0.04 + i * 0.035, 'sine', (Math.random() - 0.5) * 12));
    this._noiseBurst(out, { t0: t0 + 0.05, dur: 0.6, freq: 6000, q: 0.6, amp: 0.12, type: 'highpass' });
  }

  bind() {
    if (!this.ok) return;
    const t0 = this.ctx.currentTime;
    const out = this._out(0.45, 0.2);
    this._noiseBurst(out, { t0, dur: 0.35, freq: 300, q: 3, amp: 0.6, sweepTo: 90 });
    this._partial(out, 82, 0.4, 0.4, t0, 'sine');
  }

  roll() {
    if (!this.ok) return;
    const t0 = this.ctx.currentTime;
    this._noiseBurst(this._out(0.3, 0.05), { t0, dur: 0.28, freq: 500, q: 0.7, amp: 0.4, sweepTo: 1800 });
  }

  hurt() {
    if (!this.ok) return;
    const t0 = this.ctx.currentTime;
    const out = this._out(0.55, 0.15);
    this._partial(out, 95, 0.6, 0.25, t0, 'sine');
    this._noiseBurst(out, { t0, dur: 0.18, freq: 400, q: 0.6, amp: 0.6, type: 'lowpass' });
  }

  breakSfx() {
    if (!this.ok) return;
    const t0 = this.ctx.currentTime;
    const out = this._out(0.6, 0.4);
    this._noiseBurst(out, { t0, dur: 0.5, freq: 2600, q: 0.5, amp: 0.7, sweepTo: 600 });
    [1, 1.41, 2.13, 3.3].forEach((r, i) => this._partial(out, 640 * r, 0.2, 0.7 - i * 0.12, t0, 'sine', 30 * (i % 2 ? 1 : -1)));
  }

  pickup() {
    if (!this.ok) return;
    const t0 = this.ctx.currentTime;
    const out = this._out(0.3, 0.2);
    this._partial(out, 1568, 0.25, 0.25, t0);
    this._partial(out, 2093, 0.2, 0.3, t0 + 0.05);
  }

  chime() {
    if (!this.ok) return;
    const t0 = this.ctx.currentTime;
    const out = this._out(0.22, 0.35);
    this._partial(out, 880, 0.25, 0.6, t0);
    this._partial(out, 1318.5, 0.18, 0.7, t0 + 0.07);
  }

  bark(kind = 'hound') {
    if (!this.ok) return;
    const t0 = this.ctx.currentTime;
    const out = this._out(0.32, 0.2);
    // a clapper-skull "bark" — a small, nasty, detuned bell
    [1, 2.4, 3.9].forEach((r, i) => this._partial(out, 410 * r, 0.25 / (i + 1), 0.4, t0, 'square', i * 25));
    this._noiseBurst(out, { t0, dur: 0.1, freq: 1500, q: 1, amp: 0.3 });
  }

  /** Low drone + sparse pentatonic plucks (miyako-bushi: D Eb G A Bb). */
  startAmbience() {
    if (!this.ctx || this.ambienceOn) return;
    this.ambienceOn = true;
    const ctx = this.ctx;
    const out = this._out(0.12, 0.6);
    // wind
    const src = ctx.createBufferSource();
    src.buffer = this._noise; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.4;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lfoG = ctx.createGain(); lfoG.gain.value = 260;
    lfo.connect(lfoG).connect(f.frequency);
    const wg = ctx.createGain(); wg.gain.value = 0.55;
    src.connect(f).connect(wg).connect(out);
    src.start(); lfo.start();
    // drone
    [73.42, 110.0].forEach((fr) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = fr;
      const g = ctx.createGain(); g.gain.value = 0.16;
      o.connect(g).connect(out); o.start();
    });
    const notes = [293.66, 311.13, 392.0, 440.0, 466.16, 587.33, 622.25];
    const pluck = () => {
      if (!this.ambienceOn) return;
      if (!this.muted) {
        const t0 = ctx.currentTime + 0.02;
        const n = notes[Math.floor(Math.random() * notes.length)];
        const o2 = this._out(0.08, 0.7);
        this._partial(o2, n, 0.5, 2.2, t0, 'triangle');
        this._partial(o2, n * 2.01, 0.15, 0.9, t0, 'sine');
      }
      setTimeout(pluck, 1400 + Math.random() * 2600);
    };
    setTimeout(pluck, 1800);
  }
}
