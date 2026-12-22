const MUTE_KEY = 'cursed_duel_muted';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted: boolean = false;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      this.muted = false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    return this.muted;
  }

  public unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state === 'suspended') return null;
    return this.ctx;
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 1.5;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private playNoiseSweep(
    duration: number,
    startFreq: number,
    endFreq: number,
    q: number,
    gainVal: number,
    type: BiquadFilterType = 'bandpass',
    delay = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(startFreq, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    filter.Q.setValueAtTime(q, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + Math.min(0.015, duration * 0.15));
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  public playHit(heavy = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = heavy ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(heavy ? 185 : 245, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 32 : 55, now + (heavy ? 0.17 : 0.09));

    gain.gain.setValueAtTime(heavy ? 0.3 : 0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.2 : 0.1));

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + (heavy ? 0.22 : 0.12));

    this.playNoiseSweep(heavy ? 0.13 : 0.06, heavy ? 1100 : 1600, 320, 1.4, heavy ? 0.2 : 0.1);
  }

  public playSlash(): void {
    this.playNoiseSweep(0.11, 3800, 900, 2.0, 0.18, 'highpass');
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1150, now);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.11);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /**
   * Menacing layered razor-whip + metallic shriek + sub-bass reality cut for Sukuna's Dismantle & Cleave
   */
  public playSukunaSlash(variant: 'dismantle' | 'cleave' | 'shrine' = 'dismantle'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const intensity = variant === 'cleave' ? 1.35 : variant === 'shrine' ? 0.85 : 1.0;

    // 1. Sharp supersonic tearing air transient
    this.playNoiseSweep(
      variant === 'cleave' ? 0.26 : 0.19,
      variant === 'cleave' ? 5600 : 4800,
      420,
      3.4,
      0.26 * intensity,
      'bandpass',
    );

    // 2. High metallic katana/shrine ring
    const ring = ctx.createOscillator();
    const ringGain = ctx.createGain();
    ring.type = 'sawtooth';
    const baseFreq = variant === 'cleave' ? 2450 : 1950 + (Math.random() - 0.5) * 320;
    ring.frequency.setValueAtTime(baseFreq, now);
    ring.frequency.exponentialRampToValueAtTime(190, now + (variant === 'cleave' ? 0.24 : 0.15));

    const ringFilter = ctx.createBiquadFilter();
    ringFilter.type = 'bandpass';
    ringFilter.frequency.setValueAtTime(2200, now);
    ringFilter.Q.setValueAtTime(4.5, now);

    ringGain.gain.setValueAtTime(0.18 * intensity, now);
    ringGain.gain.exponentialRampToValueAtTime(0.001, now + (variant === 'cleave' ? 0.28 : 0.17));

    ring.connect(ringFilter);
    ringFilter.connect(ringGain);
    ringGain.connect(ctx.destination);
    ring.start(now);
    ring.stop(now + 0.3);

    // 3. Ominous low sub-bass cleave thud
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(variant === 'cleave' ? 150 : 120, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + (variant === 'cleave' ? 0.26 : 0.14));
    subGain.gain.setValueAtTime(0.28 * intensity, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + (variant === 'cleave' ? 0.28 : 0.16));
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.3);

    // 4. Secondary delayed cross-cut echo for Cleave grid!
    if (variant === 'cleave') {
      this.playNoiseSweep(0.22, 6200, 750, 2.8, 0.22, 'highpass', 0.065);
      this.playNoiseSweep(0.18, 4200, 380, 3.0, 0.2, 'bandpass', 0.13);
    }
  }

  public playDomainCounter(kind: 'wicker' | 'simple' | 'blossom'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs =
      kind === 'wicker'
        ? [110, 165, 247]
        : kind === 'blossom'
        ? [440, 659, 880]
        : [261.6, 392, 523.2];

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'wicker' ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(f * 0.9, now);
      osc.frequency.exponentialRampToValueAtTime(f, now + 0.14);
      gain.gain.setValueAtTime(0.085 / (idx * 0.4 + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.58);
    });
    this.playNoiseSweep(0.24, 1800, 900, 1.8, 0.12, 'bandpass');
  }

  public playInfinityStop(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.18);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playDomainAmp(isSukuna = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const base = isSukuna ? 82.4 : 138.6;
    [base, base * 1.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isSukuna ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq * 0.72, now);
      osc.frequency.exponentialRampToValueAtTime(freq, now + 0.18);
      gain.gain.setValueAtTime(isSukuna ? 0.14 / (i + 1) : 0.1 / (i + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.45);
    });
    this.playNoiseSweep(0.32, isSukuna ? 900 : 1400, 260, 2.2, isSukuna ? 0.2 : 0.13, 'bandpass');
  }

  /**
   * Suspenseful glass-barrier shatter + dropping dread drone + double heartbeat pulse
   * played when a weaker character's Domain Expansion instantly collapses!
   */
  public playDomainCollapse(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Sharp glass crack burst
    this.playNoiseSweep(0.38, 6800, 950, 3.2, 0.3, 'highpass');
    this.playNoiseSweep(0.62, 4400, 320, 2.4, 0.24, 'bandpass', 0.06);

    // 2. Ominous dropping sub-bass dread tone
    const dread = ctx.createOscillator();
    const dreadGain = ctx.createGain();
    dread.type = 'sawtooth';
    dread.frequency.setValueAtTime(118, now);
    dread.frequency.exponentialRampToValueAtTime(28, now + 1.45);
    dreadGain.gain.setValueAtTime(0.24, now);
    dreadGain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
    dread.connect(dreadGain);
    dreadGain.connect(ctx.destination);
    dread.start(now);
    dread.stop(now + 1.55);

    // 3. Crystalline shard chimes scattering
    [1320, 1760, 2093, 987, 1568].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + idx * 0.045;
      osc.frequency.setValueAtTime(f, t0);
      osc.frequency.exponentialRampToValueAtTime(f * 0.48, t0 + 0.36);
      g.gain.setValueAtTime(0.075, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.38);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.4);
    });

    // 4. Suspenseful double heartbeat (lub-dub)
    [0.45, 0.68, 1.05, 1.24].forEach((offset, idx) => {
      const hb = ctx.createOscillator();
      const hg = ctx.createGain();
      hb.type = 'sine';
      hb.frequency.setValueAtTime(idx % 2 === 0 ? 74 : 58, now + offset);
      hb.frequency.exponentialRampToValueAtTime(30, now + offset + 0.16);
      hg.gain.setValueAtTime(idx % 2 === 0 ? 0.32 : 0.22, now + offset);
      hg.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.18);
      hb.connect(hg);
      hg.connect(ctx.destination);
      hb.start(now + offset);
      hb.stop(now + offset + 0.2);
    });
  }

  /**
   * Iconic heavy metallic dharma wheel turn (*CHAK!*) when Mahoraga adapts
   */
  public playMahoragaWheelTurn(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Sharp mechanical gear clack
    this.playNoiseSweep(0.08, 3100, 1200, 4.5, 0.3, 'bandpass');

    // Heavy ominous brass bell resonance
    const partials = [146.8, 293.6, 440, 784];
    partials.forEach((p, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(p, now + 0.02);
      osc.frequency.exponentialRampToValueAtTime(p * 0.92, now + 0.85);
      gain.gain.setValueAtTime(0.18 / (idx + 1), now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + 0.02);
      osc.stop(now + 0.95);
    });
  }

  public playTechniqueSteal(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Rising dark siphon sweep
    this.playNoiseSweep(0.45, 220, 3200, 2.2, 0.25, 'bandpass');
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(310, now + 0.25);
    osc.frequency.exponentialRampToValueAtTime(64, now + 0.55);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  public playUnlimitedVoidKo(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Cosmic shattering chord + vacuum silence drop
    const tones = [98, 196, 293.6, 587.3, 1174.6];
    tones.forEach((t, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(t, now);
      osc.frequency.exponentialRampToValueAtTime(t * 0.28, now + 1.35);
      gain.gain.setValueAtTime(0.18 / (i * 0.35 + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.45);
    });
    this.playNoiseSweep(0.85, 6500, 120, 0.7, 0.28, 'lowpass');
  }

  public playBlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.08);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  public playDash(): void {
    this.playNoiseSweep(0.14, 1400, 500, 0.9, 0.14, 'bandpass');
  }

  public playBlackFlash(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(160, now);
    sub.frequency.exponentialRampToValueAtTime(26, now + 0.44);
    subGain.gain.setValueAtTime(0.42, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.48);

    const crack = ctx.createOscillator();
    const crackGain = ctx.createGain();
    crack.type = 'sawtooth';
    crack.frequency.setValueAtTime(2100, now);
    crack.frequency.exponentialRampToValueAtTime(75, now + 0.22);
    crackGain.gain.setValueAtTime(0.2, now);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    crack.connect(crackGain);
    crackGain.connect(ctx.destination);
    crack.start(now);
    crack.stop(now + 0.26);

    this.playNoiseSweep(0.3, 3200, 420, 0.8, 0.25, 'bandpass');
  }

  public playReversalRed(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Bright repulsion snap + bass shockwave
    const core = ctx.createOscillator();
    const coreGain = ctx.createGain();
    core.type = 'sawtooth';
    core.frequency.setValueAtTime(520, now);
    core.frequency.exponentialRampToValueAtTime(980, now + 0.08);
    core.frequency.exponentialRampToValueAtTime(110, now + 0.42);
    coreGain.gain.setValueAtTime(0.16, now);
    coreGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    core.connect(coreGain);
    coreGain.connect(ctx.destination);
    core.start(now);
    core.stop(now + 0.46);

    const boom = ctx.createOscillator();
    const boomGain = ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(160, now + 0.04);
    boom.frequency.exponentialRampToValueAtTime(42, now + 0.46);
    boomGain.gain.setValueAtTime(0.28, now + 0.04);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    boom.connect(boomGain);
    boomGain.connect(ctx.destination);
    boom.start(now + 0.04);
    boom.stop(now + 0.5);

    this.playNoiseSweep(0.32, 2400, 320, 1.1, 0.22, 'bandpass');
  }

  public playLightDash(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const whip = ctx.createOscillator();
    const whipGain = ctx.createGain();
    whip.type = 'sawtooth';
    whip.frequency.setValueAtTime(1950, now);
    whip.frequency.exponentialRampToValueAtTime(280, now + 0.14);
    whipGain.gain.setValueAtTime(0.14, now);
    whipGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    whip.connect(whipGain);
    whipGain.connect(ctx.destination);
    whip.start(now);
    whip.stop(now + 0.17);

    const ping = ctx.createOscillator();
    const pingGain = ctx.createGain();
    ping.type = 'triangle';
    ping.frequency.setValueAtTime(3400, now);
    ping.frequency.exponentialRampToValueAtTime(1100, now + 0.08);
    pingGain.gain.setValueAtTime(0.11, now);
    pingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    ping.connect(pingGain);
    pingGain.connect(ctx.destination);
    ping.start(now);
    ping.stop(now + 0.1);

    this.playNoiseSweep(0.13, 5200, 900, 2.2, 0.14, 'bandpass');
  }

  public playLightLance(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const beam = ctx.createOscillator();
    const beamGain = ctx.createGain();
    beam.type = 'sawtooth';
    beam.frequency.setValueAtTime(2800, now);
    beam.frequency.exponentialRampToValueAtTime(620, now + 0.24);
    beamGain.gain.setValueAtTime(0.18, now);
    beamGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    beam.connect(beamGain);
    beamGain.connect(ctx.destination);
    beam.start(now);
    beam.stop(now + 0.27);

    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(150, now + 0.01);
    sub.frequency.exponentialRampToValueAtTime(36, now + 0.34);
    subGain.gain.setValueAtTime(0.28, now + 0.01);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now + 0.01);
    sub.stop(now + 0.38);

    this.playNoiseSweep(0.24, 6000, 680, 1.4, 0.2, 'bandpass');
  }

  public playHollowPurple(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const freqs = [110, 165, 220, 330];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(f * 0.7, now);
      osc.frequency.exponentialRampToValueAtTime(f * 1.45, now + 0.34);
      osc.frequency.exponentialRampToValueAtTime(f * 0.38, now + 0.8);
      gain.gain.setValueAtTime(0.095, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.82);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.84);
    });
    this.playNoiseSweep(0.58, 900, 180, 0.6, 0.22, 'lowpass');
  }

  public playDivineFlame(): void {
    this.playNoiseSweep(0.72, 1200, 220, 0.45, 0.32, 'lowpass');
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(100, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.65);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.72);
  }

  public playFugaCharge(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Rising furnace draw + crackling ignition hiss
    this.playNoiseSweep(1.05, 220, 1450, 1.1, 0.28, 'bandpass');
    [110, 164.8, 220].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.9, now + 0.95);
      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.14 / (i + 1), now + 0.78);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.08);
    });
  }

  public playFugaExplosion(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Apocalyptic sub-bass shockwave boom
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(128, now);
    sub.frequency.exponentialRampToValueAtTime(22, now + 1.35);
    subGain.gain.setValueAtTime(0.46, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.45);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 1.5);

    // Crushing furnace distortion blast
    const rumble = ctx.createOscillator();
    const rumbleGain = ctx.createGain();
    rumble.type = 'sawtooth';
    rumble.frequency.setValueAtTime(72, now);
    rumble.frequency.exponentialRampToValueAtTime(26, now + 1.15);
    rumbleGain.gain.setValueAtTime(0.28, now);
    rumbleGain.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
    rumble.connect(rumbleGain);
    rumbleGain.connect(ctx.destination);
    rumble.start(now);
    rumble.stop(now + 1.28);

    // Wide roaring fireball shockwave noise
    this.playNoiseSweep(1.55, 2200, 140, 0.35, 0.44, 'lowpass');
    this.playNoiseSweep(1.2, 950, 180, 0.7, 0.28, 'bandpass');
  }

  public playShadowDive(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.36);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.42);
    this.playNoiseSweep(0.32, 720, 140, 0.9, 0.2, 'bandpass');
  }

  public playRabbitSwarm(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 5; i++) {
      const t = now + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(280 + i * 75 + Math.random() * 60, t);
      osc.frequency.exponentialRampToValueAtTime(620 + i * 80, t + 0.06);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.12);
    }
    this.playNoiseSweep(0.45, 1600, 520, 0.8, 0.16, 'bandpass');
  }

  public playTelekinesisGrab(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [220, 330, 440].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq * 0.7, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.45, now + 0.34);
      gain.gain.setValueAtTime(0.16 / (i + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.45);
    });
    this.playNoiseSweep(0.32, 300, 1400, 1.5, 0.16, 'bandpass');
  }

  public playTelekinesisSlam(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const sub = ctx.createOscillator();
    const gain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(165, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.38);
    gain.gain.setValueAtTime(0.42, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    sub.connect(gain);
    gain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.44);
    this.playNoiseSweep(0.36, 1800, 160, 0.5, 0.32, 'lowpass');
  }

  public playDomainExpansion(isSukuna = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const partials = isSukuna ? [55, 82.4, 110, 164.8] : [82.4, 123.5, 164.8, 246.9];
    partials.forEach((p, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(p, now);
      osc.frequency.exponentialRampToValueAtTime(p * 0.94, now + 1.45);
      gain.gain.setValueAtTime(0.22 / (i + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.6);
    });

    this.playNoiseSweep(0.95, isSukuna ? 320 : 620, 120, 1.8, 0.25, 'bandpass');
  }

  public playRoundGong(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.45);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.52);
  }

  public playKo(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.72);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.76);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.78);
    this.playNoiseSweep(0.5, 520, 140, 0.8, 0.26, 'lowpass');
  }

  public playUiSelect(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(540, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.06);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  public playWorldCutChant(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Deep ominous dimensional hum rising toward the cut
    [48, 72, 144].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 2 ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(freq * 0.72, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.38, now + 0.96);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(i === 2 ? 0.08 : 0.22, now + 0.65);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.12);
    });

    // High crystalline tension ring
    const ring = ctx.createOscillator();
    const ringGain = ctx.createGain();
    ring.type = 'triangle';
    ring.frequency.setValueAtTime(1120, now + 0.15);
    ring.frequency.exponentialRampToValueAtTime(2240, now + 0.98);
    ringGain.gain.setValueAtTime(0.001, now + 0.15);
    ringGain.gain.linearRampToValueAtTime(0.11, now + 0.85);
    ringGain.gain.exponentialRampToValueAtTime(0.001, now + 1.02);
    ring.connect(ringGain);
    ringGain.connect(ctx.destination);
    ring.start(now + 0.15);
    ring.stop(now + 1.06);

    this.playNoiseSweep(0.95, 220, 3800, 1.8, 0.18, 'bandpass');
  }

  public playWorldCutSever(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Razor reality-splitting snap
    const snap = ctx.createOscillator();
    const snapGain = ctx.createGain();
    snap.type = 'sawtooth';
    snap.frequency.setValueAtTime(4200, now);
    snap.frequency.exponentialRampToValueAtTime(64, now + 0.24);
    snapGain.gain.setValueAtTime(0.32, now);
    snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    snap.connect(snapGain);
    snapGain.connect(ctx.destination);
    snap.start(now);
    snap.stop(now + 0.3);

    // Massive existential sub-bass collapse
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(115, now + 0.02);
    sub.frequency.exponentialRampToValueAtTime(18, now + 1.15);
    subGain.gain.setValueAtTime(0.38, now + 0.02);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now + 0.02);
    sub.stop(now + 1.22);

    // Shattering spacetime glass hiss
    this.playNoiseSweep(0.68, 7400, 180, 0.7, 0.34, 'bandpass');
    this.playNoiseSweep(0.92, 480, 42, 0.5, 0.3, 'lowpass');
  }

  public playUnlimitedPurpleCharge(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Dual opposing pitches (Lapse Blue & Reversal Red) spiraling into singularity
    [180, 740].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(i === 0 ? 520 : 320, now + 1.85);
      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 1.45);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.95);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 2.0);
    });
    this.playNoiseSweep(1.85, 280, 3400, 1.4, 0.22, 'bandpass');
  }

  public playUnlimitedPurpleBlast(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(150, now);
    sub.frequency.exponentialRampToValueAtTime(20, now + 1.5);
    subGain.gain.setValueAtTime(0.48, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.6);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 1.65);

    const chord = [110, 220, 329.6, 554.4];
    chord.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f * 1.15, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.34, now + 1.35);
      g.gain.setValueAtTime(0.13 / (idx * 0.35 + 1), now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.45);
    });
    this.playNoiseSweep(1.5, 4200, 110, 0.45, 0.42, 'lowpass');
  }

  public playAgitoSummon(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Thunderclap + deep bestial chimera roar
    this.playNoiseSweep(0.45, 5800, 240, 1.5, 0.3, 'bandpass');
    const roar = ctx.createOscillator();
    const g = ctx.createGain();
    roar.type = 'sawtooth';
    roar.frequency.setValueAtTime(145, now + 0.04);
    roar.frequency.exponentialRampToValueAtTime(52, now + 0.65);
    g.gain.setValueAtTime(0.24, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    roar.connect(g);
    g.connect(ctx.destination);
    roar.start(now + 0.04);
    roar.stop(now + 0.75);
  }

  public playRikaSummon(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Eerie high spectral shriek + deep cursed queen bass swell
    this.playNoiseSweep(0.58, 3600, 620, 2.2, 0.24, 'bandpass');
    const shriek = ctx.createOscillator();
    const sGain = ctx.createGain();
    shriek.type = 'sawtooth';
    shriek.frequency.setValueAtTime(640, now + 0.02);
    shriek.frequency.exponentialRampToValueAtTime(1180, now + 0.2);
    shriek.frequency.exponentialRampToValueAtTime(280, now + 0.72);
    sGain.gain.setValueAtTime(0.08, now + 0.02);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
    shriek.connect(sGain);
    sGain.connect(ctx.destination);
    shriek.start(now + 0.02);
    shriek.stop(now + 0.78);

    const bass = ctx.createOscillator();
    const bGain = ctx.createGain();
    bass.type = 'triangle';
    bass.frequency.setValueAtTime(115, now);
    bass.frequency.exponentialRampToValueAtTime(38, now + 0.75);
    bGain.gain.setValueAtTime(0.32, now);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
    bass.connect(bGain);
    bGain.connect(ctx.destination);
    bass.start(now);
    bass.stop(now + 0.82);
  }
}

export const soundEngine = new SoundEngine();
