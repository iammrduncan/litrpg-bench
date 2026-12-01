// Procedural Web Audio: inharmonic bells, pen scratch, stamp thud, ambience. No audio files.
export class Sound {
  constructor() { this.ctx = null; this.muted = false; this.master = null; }

  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { this.ctx = new AC(); } catch { return; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.55;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4;
    this.master.connect(comp); comp.connect(c.destination);
    // reverb-ish feedback delay for the cathedral
    this.verb = c.createDelay(1.0); this.verb.delayTime.value = 0.23;
    const fb = c.createGain(); fb.gain.value = 0.42;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    this.verb.connect(lp); lp.connect(fb); fb.connect(this.verb); lp.connect(this.master);
    this.noiseBuf = c.createBuffer(1, c.sampleRate * 1.0, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.drone();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.55, this.ctx.currentTime, 0.05);
    return this.muted;
  }

  out(node, wet = 0.35) {
    node.connect(this.master);
    if (wet > 0) { const g = this.ctx.createGain(); g.gain.value = wet; node.connect(g); g.connect(this.verb); }
  }

  drone() {
    const c = this.ctx, g = c.createGain(); g.gain.value = 0.05;
    for (const f of [55, 82.4, 110.3]) {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const lfo = c.createOscillator(); lfo.frequency.value = 0.07 + Math.random() * 0.05;
      const lg = c.createGain(); lg.gain.value = 0.8; lfo.connect(lg); lg.connect(o.detune);
      o.connect(g); o.start(); lfo.start();
    }
    this.out(g, 0.5);
  }

  bell(base = 110, vol = 0.5, dur = 4.5) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    // church-bell partial ratios (hum, prime, tierce, quint, nominal, ...) — inharmonic
    const partials = [[0.5, 1.0], [1.0, 0.8], [1.183, 0.55], [1.506, 0.4], [2.0, 0.5], [2.514, 0.28], [2.662, 0.22], [3.011, 0.16], [4.166, 0.1]];
    const g = c.createGain(); g.gain.value = vol;
    for (const [r, a] of partials) {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = base * r * (1 + (Math.random() - .5) * 0.004);
      const e = c.createGain();
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(a, t + 0.006);
      e.gain.exponentialRampToValueAtTime(0.0008, t + dur * (1.2 - r * 0.18));
      o.connect(e); e.connect(g); o.start(t); o.stop(t + dur + 0.2);
    }
    this.out(g, 0.6);
  }

  noise(dur, freq, q, vol, type = 'bandpass', wet = 0.2) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const e = c.createGain(); e.gain.setValueAtTime(vol, t); e.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(e); this.out(e, wet); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }

  tone(freq, dur, vol, type = 'sine', slide = 0, wet = 0.25) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    const e = c.createGain(); e.gain.setValueAtTime(vol, t); e.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(e); this.out(e, wet); o.start(t); o.stop(t + dur + 0.05);
  }

  pen() { this.noise(0.09, 3800, 2.5, 0.18, 'bandpass', 0.05); }
  stamp() { this.tone(70, 0.5, 0.7, 'sine', 0.5, 0.3); this.noise(0.12, 900, 0.8, 0.4, 'lowpass', 0.3); }
  clause() { this.tone(660, 0.5, 0.12, 'triangle', 1.5, 0.5); this.tone(990, 0.6, 0.06, 'sine', 1.0, 0.5); }
  hurt() { this.tone(180, 0.18, 0.25, 'sawtooth', 0.5, 0.1); }
  thud() { this.tone(55, 0.35, 0.6, 'sine', 0.6, 0.4); this.noise(0.2, 300, 0.7, 0.35, 'lowpass', 0.3); }
  heal() { this.tone(880, 0.35, 0.1, 'sine', 1.25, 0.4); }
  chain() { for (let i = 0; i < 5; i++) setTimeout(() => this.noise(0.05, 5200 + Math.random() * 1800, 8, 0.12, 'bandpass', 0.3), i * 45); }
  fail() { this.tone(140, 0.25, 0.18, 'square', 0.8, 0.05); }
  default() { this.tone(90, 0.9, 0.35, 'sawtooth', 0.4, 0.3); this.noise(0.6, 400, 1, 0.25, 'lowpass', 0.2); }

  onEvent(e) {
    if (!this.ctx) return;
    switch (e.type) {
      case 'toll': this.bell(98, 0.55, 5); break;
      case 'tollWarn': this.bell(392, 0.08, 1.2); break;
      case 'stayHeld': this.tone(1320, 0.4, 0.07, 'sine', 0.98, 0.6); break;
      case 'pen': this.pen(); break;
      case 'cast': e.key === 'strike_through' ? (this.noise(0.25, 2600, 1.2, 0.3, 'bandpass', 0.2), this.clause()) : this.clause(); break;
      case 'gavel': this.thud(); break;
      case 'damage': if (e.who === 'hy') this.hurt(); break;
      case 'heal': this.heal(); break;
      case 'lien': this.chain(); break;
      case 'castFail': this.fail(); break;
      case 'default': this.default(); break;
      case 'phase': this.bell(65, 0.6, 7); break;
      case 'channelStart': this.pen(); setTimeout(() => this.pen(), 140); break;
      case 'filed': this.stamp(); setTimeout(() => this.bell(196, 0.35, 6), 220); break;
      case 'over': if (e.outcome === 'win') { this.bell(262, 0.3, 6); setTimeout(() => this.bell(330, 0.25, 6), 300); } else this.bell(49, 0.7, 9); break;
    }
  }
}
