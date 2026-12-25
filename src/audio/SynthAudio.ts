export type BgmIntensity = 'off' | 'lobby' | 'combat' | 'boss_p2';

export class SynthAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  public muted = false;

  private bgmIntensity: BgmIntensity = 'off';
  private bgmTimer: number | null = null;
  private bgmStep = 0;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (this.bgmIntensity !== 'off' && this.bgmTimer === null) {
      this.startBgmLoop();
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  public setBgmIntensity(intensity: BgmIntensity): void {
    if (this.bgmIntensity === intensity) return;
    this.bgmIntensity = intensity;
    this.stopBgmLoop();
    if (intensity !== 'off' && this.ctx) {
      this.startBgmLoop();
    }
  }

  private stopBgmLoop(): void {
    if (this.bgmTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private startBgmLoop(): void {
    if (typeof window === 'undefined' || !this.ctx) return;
    this.stopBgmLoop();
    const stepMs = this.bgmIntensity === 'boss_p2' ? 145 : this.bgmIntensity === 'combat' ? 185 : 320;
    this.bgmTimer = window.setInterval(() => this.playBgmStep(), stepMs);
  }

  private playBgmStep(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const step = this.bgmStep++ % 16;

    // Dark-synth D minor pentatonic bass & arp frequencies
    const bassNotes = this.bgmIntensity === 'boss_p2'
      ? [73.42, 73.42, 87.31, 73.42, 98.0, 87.31, 65.41, 73.42]
      : [73.42, 73.42, 73.42, 87.31, 65.41, 65.41, 82.41, 73.42];
    const arpNotes = this.bgmIntensity === 'boss_p2'
      ? [293.66, 349.23, 440.0, 523.25, 587.33, 523.25, 440.0, 329.63]
      : [220.0, 261.63, 293.66, 349.23, 440.0, 349.23, 293.66, 261.63];

    // Sub-bass pulse on even steps
    if (step % 2 === 0) {
      const osc = this.ctx.createOscillator();
      osc.type = this.bgmIntensity === 'boss_p2' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(bassNotes[(step / 2) % bassNotes.length], now);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(this.bgmIntensity === 'boss_p2' ? 380 : 240, now);

      const g = this.ctx.createGain();
      const vol = this.bgmIntensity === 'lobby' ? 0.035 : 0.065;
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

      osc.connect(filter).connect(g).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    }

    // Arcane arpeggio note during combat / boss
    if (this.bgmIntensity !== 'lobby') {
      const arp = this.ctx.createOscillator();
      arp.type = 'sine';
      arp.frequency.setValueAtTime(arpNotes[step % arpNotes.length], now);
      const ag = this.ctx.createGain();
      const vol = this.bgmIntensity === 'boss_p2' ? 0.045 : 0.028;
      ag.gain.setValueAtTime(vol, now);
      ag.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      arp.connect(ag).connect(this.ctx.destination);
      arp.start(now);
      arp.stop(now + 0.15);
    }
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 1.0;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  public playSwing(pitch = 1.0): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900 * pitch, now);
    filter.frequency.exponentialRampToValueAtTime(260 * pitch, now + 0.14);
    filter.Q.value = 2.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.17);
  }

  public playHit(heavy = false): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = heavy ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(heavy ? 165 : 240, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 38 : 65, now + (heavy ? 0.2 : 0.11));

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(heavy ? 0.3 : 0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.22 : 0.12));

    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + (heavy ? 0.23 : 0.13));

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = heavy ? 1200 : 1800;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(heavy ? 0.22 : 0.12, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      n.connect(f).connect(ng).connect(this.ctx.destination);
      n.start(now);
      n.stop(now + 0.1);
    }
  }

  public playBlock(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.09);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playParry(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Crisp metallic harmonic clang
    for (const freq of [1180, 1770, 2640]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.96, now + 0.42);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.46);
    }
  }

  public playCast(freqStart = 520, freqEnd = 960): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(freqEnd, now + 0.16);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playLaser(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.35);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1200;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    osc.connect(filter).connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.39);
  }

  public playExplosion(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(115, now);
    sub.frequency.exponentialRampToValueAtTime(26, now + 0.48);

    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.36, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    sub.connect(sg).connect(this.ctx.destination);
    sub.start(now);
    sub.stop(now + 0.52);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(950, now);
      f.frequency.exponentialRampToValueAtTime(140, now + 0.42);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.28, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      n.connect(f).connect(ng).connect(this.ctx.destination);
      n.start(now);
      n.stop(now + 0.45);
    }
  }

  public playDash(): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;

    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.setValueAtTime(750, now);
    f.frequency.exponentialRampToValueAtTime(2200, now + 0.12);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    n.connect(f).connect(g).connect(this.ctx.destination);
    n.start(now);
    n.stop(now + 0.15);
  }

  public playStagger(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    for (const [freq, delay] of [[420, 0], [310, 0.07], [210, 0.14]] as const) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + delay);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.15, now + delay);
      g.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.24);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + 0.26);
    }
  }

  public playRoundBell(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.66);
  }
}

