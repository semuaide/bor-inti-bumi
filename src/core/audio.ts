export class Sound {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  musicGain: GainNode | null = null;
  sfxGain: GainNode | null = null;
  musicOn = true;
  sfxOn = true;
  noiseBuf: AudioBuffer | null = null;
  musicT = 0;
  step = 0;
  drillOn = false;
  drillOsc: OscillatorNode | null = null;
  drillGain: GainNode | null = null;
  unlocked = false;

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.92;
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -8;
      limiter.knee.value = 0;
      limiter.ratio.value = 18;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.12;
      this.master.connect(limiter);
      limiter.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain.connect(this.master);
      this.sfxGain.connect(this.master);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    this.ensureRunning();
    if (!this.unlocked && this.ctx) {
      const silent = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
      const src = this.ctx.createBufferSource();
      src.buffer = silent;
      src.connect(this.ctx.destination);
      src.start(0);
      this.unlocked = true;
    }
    this.apply();
  }

  ensureRunning() {
    if (!this.ctx || document.hidden) return;
    if (this.ctx.state !== "running") void this.ctx.resume();
  }

  apply() {
    if (this.musicGain) this.musicGain.gain.value = this.musicOn ? 0.62 : 0;
    if (this.sfxGain) this.sfxGain.gain.value = this.sfxOn ? 0.95 : 0;
  }

  tone(f0: number, f1: number, dur: number, type: OscillatorType = "sine", vol = 0.16, delay = 0) {
    if (!this.ctx || !this.sfxGain || !this.sfxOn) return;
    this.ensureRunning();
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.sfxGain);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  noise(dur: number, freq: number, vol = 0.16) {
    if (!this.ctx || !this.sfxGain || !this.noiseBuf || !this.sfxOn) return;
    this.ensureRunning();
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = freq;
    f.Q.value = 0.7;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    s.start(t);
    s.stop(t + dur + 0.02);
  }

  setDrilling(on: boolean) {
    if (!this.ctx || !this.sfxGain) return;
    this.ensureRunning();
    if (on && !this.drillOn) {
      this.drillOsc = this.ctx.createOscillator();
      this.drillGain = this.ctx.createGain();
      this.drillOsc.type = "sawtooth";
      this.drillOsc.frequency.value = 92;
      this.drillGain.gain.value = this.sfxOn ? 0.09 : 0;
      this.drillOsc.connect(this.drillGain);
      this.drillGain.connect(this.sfxGain);
      this.drillOsc.start();
      this.drillOn = true;
    } else if (!on && this.drillOn) {
      try {
        this.drillOsc?.stop();
      } catch {
        /* sudah berhenti */
      }
      this.drillOsc = null;
      this.drillOn = false;
    } else if (this.drillGain) {
      this.drillGain.gain.value = on && this.sfxOn ? 0.09 : 0;
    }
  }

  dig() {
    this.noise(0.09, 520, 0.14);
    this.tone(140, 90, 0.07, "square", 0.05);
  }
  crystal() {
    this.tone(880, 1400, 0.14, "sine", 0.16);
    this.tone(1320, 1760, 0.18, "triangle", 0.1, 0.04);
  }
  relic() {
    [0, 4, 7, 12].forEach((s, i) => this.tone(440 * Math.pow(2, s / 12), 440 * Math.pow(2, s / 12), 0.2, "triangle", 0.14, i * 0.07));
  }
  boom() {
    this.noise(0.38, 180, 0.32);
    this.tone(110, 42, 0.32, "sine", 0.28);
  }
  hurt() {
    this.tone(220, 80, 0.18, "sawtooth", 0.16);
  }
  bank() {
    this.tone(520, 780, 0.16, "triangle", 0.14);
  }
  click() {
    this.tone(640, 900, 0.06, "square", 0.08);
  }
  win() {
    [0, 4, 7, 12, 16].forEach((s, i) => this.tone(392 * Math.pow(2, s / 12), 392 * Math.pow(2, s / 12), 0.24, "triangle", 0.16, i * 0.09));
  }
  lose() {
    [0, -3, -7].forEach((s, i) => this.tone(330 * Math.pow(2, s / 12), 220, 0.24, "sine", 0.16, i * 0.14));
  }

  music(dt: number, deep: boolean) {
    if (!this.ctx || !this.musicGain || !this.musicOn) return;
    this.ensureRunning();
    this.musicT -= dt;
    if (this.musicT > 0) return;
    this.musicT += deep ? 0.26 : 0.32;
    const roots = deep ? [98, 87.3, 82.4, 73.4] : [130.8, 146.8, 123.5, 110];
    const melody = deep ? [0, 3, 5, 7, 5, 3, 2, 0] : [0, 4, 7, 4, 9, 7, 4, 2];
    const root = roots[Math.floor(this.step / 8) % 4];
    const s = this.step % 8;
    const t = this.ctx.currentTime;
    const lead = this.ctx.createOscillator();
    const lg = this.ctx.createGain();
    lead.type = "triangle";
    lead.frequency.value = root * Math.pow(2, melody[s] / 12);
    lg.gain.setValueAtTime(0.0001, t);
    lg.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
    lg.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    lead.connect(lg);
    lg.connect(this.musicGain);
    lead.start(t);
    lead.stop(t + 0.26);

    const bass = this.ctx.createOscillator();
    const bg = this.ctx.createGain();
    bass.type = "sine";
    bass.frequency.value = root / 2;
    bg.gain.setValueAtTime(0.0001, t);
    bg.gain.exponentialRampToValueAtTime(s % 2 === 0 ? 0.2 : 0.1, t + 0.02);
    bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    bass.connect(bg);
    bg.connect(this.musicGain);
    bass.start(t);
    bass.stop(t + 0.3);

    if (s % 2 === 0 && this.noiseBuf) {
      const hat = this.ctx.createBufferSource();
      hat.buffer = this.noiseBuf;
      const hf = this.ctx.createBiquadFilter();
      hf.type = "highpass";
      hf.frequency.value = 2400;
      const hg = this.ctx.createGain();
      hg.gain.setValueAtTime(0.045, t);
      hg.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      hat.connect(hf);
      hf.connect(hg);
      hg.connect(this.musicGain);
      hat.start(t);
      hat.stop(t + 0.06);
    }
    this.step++;
  }

  suspend() {
    void this.ctx?.suspend();
  }
  resume() {
    this.ensureRunning();
  }
}
