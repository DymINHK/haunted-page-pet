/**
 * Pure Web Audio API real-time acoustic synthesizer for Haunted Page Pet.
 * ZERO external audio files (.mp3 / .wav / .ogg) and ZERO network requests.
 * Lazily initializes a single AudioContext, reuses one shared white-noise buffer,
 * and disconnects every temporary node cleanly on envelope completion.
 */

export type SoundProfile =
  | 'ghost-cat'
  | 'pumpkin-pal'
  | 'vampire-bat'
  | 'haunted-lantern';

export interface AudioBufferLike {
  getChannelData(channel: number): Float32Array;
}

export interface AudioParamLike {
  value: number;
  setValueAtTime(value: number, startTime: number): void;
  linearRampToValueAtTime(value: number, endTime: number): void;
  exponentialRampToValueAtTime(value: number, endTime: number): void;
}

export interface AudioNodeLike {
  connect(destination: AudioNodeLike): AudioNodeLike;
  disconnect(): void;
}

export interface OscillatorNodeLike extends AudioNodeLike {
  type: OscillatorType;
  frequency: AudioParamLike;
  detune: AudioParamLike;
  start(when?: number): void;
  stop(when?: number): void;
  onended: (() => void) | null;
}

export interface GainNodeLike extends AudioNodeLike {
  gain: AudioParamLike;
}

export interface BiquadFilterNodeLike extends AudioNodeLike {
  type: BiquadFilterType;
  frequency: AudioParamLike;
  Q: AudioParamLike;
}

export interface DelayNodeLike extends AudioNodeLike {
  delayTime: AudioParamLike;
}

export interface BufferSourceNodeLike extends AudioNodeLike {
  buffer: AudioBufferLike | null;
  loop: boolean;
  start(when?: number): void;
  stop(when?: number): void;
  onended: (() => void) | null;
}

export interface AudioContextLike {
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly state: string;
  readonly destination: AudioNodeLike;
  resume(): Promise<void>;
  close(): Promise<void>;
  createGain(): GainNodeLike;
  createOscillator(): OscillatorNodeLike;
  createBiquadFilter(): BiquadFilterNodeLike;
  createDelay(maxDelayTime?: number): DelayNodeLike;
  createBuffer(numOfChannels: number, length: number, sampleRate: number): AudioBufferLike;
  createBufferSource(): BufferSourceNodeLike;
}

function disconnectAll(nodes: AudioNodeLike[]): void {
  for (const node of nodes) {
    try {
      node.disconnect();
    } catch {
      // Ignore already-disconnected nodes
    }
  }
}

function clampFreq(hz: number): number {
  return Math.max(24, Math.min(18000, hz));
}

export class HauntedSoundEngine {
  private ctx: AudioContextLike | null = null;
  private masterGain: GainNodeLike | null = null;
  private sharedNoiseBuffer: AudioBufferLike | null = null;
  private muted = false;
  private variantCounter = 0;
  private readonly contextFactory: (() => AudioContextLike | null) | undefined;

  constructor(contextFactory?: () => AudioContextLike | null) {
    this.contextFactory = contextFactory;
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(muted ? 0 : 0.72, this.ctx.currentTime);
    }
  }

  private ensureContext(): { ctx: AudioContextLike; master: GainNodeLike } | null {
    if (this.muted) return null;

    if (!this.ctx) {
      if (this.contextFactory) {
        this.ctx = this.contextFactory();
      } else if (typeof window !== 'undefined') {
        const Ctor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (Ctor) {
          this.ctx = new Ctor() as unknown as AudioContextLike;
        }
      }
      if (!this.ctx) return null;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    return this.masterGain ? { ctx: this.ctx, master: this.masterGain } : null;
  }

  private getNoiseBuffer(ctx: AudioContextLike): AudioBufferLike {
    if (!this.sharedNoiseBuffer) {
      const length = Math.max(1024, Math.floor(ctx.sampleRate * 1.5));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
      this.sharedNoiseBuffer = buffer;
    }
    return this.sharedNoiseBuffer;
  }

  /**
   * Plays a theme-specific sound recipe. Alternates between each theme's
   * 2+ distinct synthesis recipes unless a specific variant index is supplied.
   */
  playThemeClick(
    profile: SoundProfile,
    comboCount = 1,
    variantOverride?: 0 | 1,
  ): boolean {
    const ready = this.ensureContext();
    if (!ready) return false;
    const { ctx, master } = ready;
    const variant = variantOverride ?? ((this.variantCounter++ % 2) as 0 | 1);
    const pitchJitter = 1 + (Math.random() - 0.5) * 0.06;

    switch (profile) {
      case 'ghost-cat':
        if (variant === 0) {
          this.synthGhostWail(ctx, master, pitchJitter);
        } else {
          this.synthSpectralMew(ctx, master, pitchJitter);
        }
        return true;

      case 'pumpkin-pal':
        if (variant === 0) {
          this.synthPumpkinPop(ctx, master, pitchJitter);
        } else {
          this.synthHollowKnock(ctx, master, pitchJitter);
        }
        return true;

      case 'vampire-bat':
        if (variant === 0) {
          this.synthBatFlutter(ctx, master, pitchJitter);
        } else {
          this.synthBatScreech(ctx, master, pitchJitter);
        }
        return true;

      case 'haunted-lantern':
        if (variant === 0) {
          this.synthLanternKnock(ctx, master, pitchJitter);
        } else {
          this.synthFlameWhoosh(ctx, master, comboCount, pitchJitter);
        }
        return true;
    }
  }

  /**
   * Ghost Cat #1: Sine-glide ghost wail with feedback delay echo.
   */
  private synthGhostWail(ctx: AudioContextLike, dest: AudioNodeLike, jitter: number): void {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const delay = ctx.createDelay(0.5);
    const fb = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(clampFreq(640 * jitter), t);
    osc.frequency.exponentialRampToValueAtTime(clampFreq(410 * jitter), t + 0.14);
    osc.frequency.exponentialRampToValueAtTime(clampFreq(560 * jitter), t + 0.28);

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.24, t + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);

    delay.delayTime.setValueAtTime(0.11, t);
    fb.gain.setValueAtTime(0.32, t);

    osc.connect(env);
    env.connect(dest);
    env.connect(delay);
    delay.connect(fb);
    fb.connect(delay);
    delay.connect(dest);

    osc.onended = () => disconnectAll([osc, env, delay, fb]);
    osc.start(t);
    osc.stop(t + 0.36);
  }

  /**
   * Ghost Cat #2: Soft formant-filtered triangle synth mew.
   */
  private synthSpectralMew(ctx: AudioContextLike, dest: AudioNodeLike, jitter: number): void {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(clampFreq(510 * jitter), t);
    osc.frequency.exponentialRampToValueAtTime(clampFreq(860 * jitter), t + 0.07);
    osc.frequency.exponentialRampToValueAtTime(clampFreq(450 * jitter), t + 0.21);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(clampFreq(1150 * jitter), t);
    filter.Q.setValueAtTime(3.2, t);

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.28, t + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.23);

    osc.connect(filter);
    filter.connect(env);
    env.connect(dest);

    osc.onended = () => disconnectAll([osc, filter, env]);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  /**
   * Pumpkin Pal #1: Lowpass-swept white-noise pop burst + punchy low thump.
   */
  private synthPumpkinPop(ctx: AudioContextLike, dest: AudioNodeLike, jitter: number): void {
    const t = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(clampFreq(2400 * jitter), t);
    filter.frequency.exponentialRampToValueAtTime(220, t + 0.14);
    filter.Q.setValueAtTime(2.6, t);

    const noiseEnv = ctx.createGain();
    noiseEnv.gain.setValueAtTime(0.0001, t);
    noiseEnv.gain.linearRampToValueAtTime(0.32, t + 0.008);
    noiseEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);

    noise.connect(filter);
    filter.connect(noiseEnv);
    noiseEnv.connect(dest);
    noise.onended = () => disconnectAll([noise, filter, noiseEnv]);
    noise.start(t);
    noise.stop(t + 0.17);

    const thump = ctx.createOscillator();
    const thumpEnv = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(clampFreq(220 * jitter), t);
    thump.frequency.exponentialRampToValueAtTime(62, t + 0.13);

    thumpEnv.gain.setValueAtTime(0.0001, t);
    thumpEnv.gain.linearRampToValueAtTime(0.34, t + 0.006);
    thumpEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);

    thump.connect(thumpEnv);
    thumpEnv.connect(dest);
    thump.onended = () => disconnectAll([thump, thumpEnv]);
    thump.start(t);
    thump.stop(t + 0.16);
  }

  /**
   * Pumpkin Pal #2: Hollow gourd wooden knock using high-Q bandpass impulse.
   */
  private synthHollowKnock(ctx: AudioContextLike, dest: AudioNodeLike, jitter: number): void {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(clampFreq(340 * jitter), t);
    osc.frequency.exponentialRampToValueAtTime(clampFreq(210 * jitter), t + 0.08);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(clampFreq(460 * jitter), t);
    filter.Q.setValueAtTime(6.5, t);

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.4, t + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);

    osc.connect(filter);
    filter.connect(env);
    env.connect(dest);

    osc.onended = () => disconnectAll([osc, filter, env]);
    osc.start(t);
    osc.stop(t + 0.14);
  }

  /**
   * Vampire Bat #1: Amplitude-modulated high-frequency wing flutter.
   */
  private synthBatFlutter(ctx: AudioContextLike, dest: AudioNodeLike, jitter: number): void {
    const t = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(clampFreq(2600 * jitter), t);
    filter.Q.setValueAtTime(1.8, t);

    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(0.16, t);

    const lfo = ctx.createOscillator();
    const lfoDepth = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(24, t);
    lfoDepth.gain.setValueAtTime(0.14, t);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.85, t + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);

    lfo.connect(lfoDepth);
    lfoDepth.connect(modGain.gain as unknown as AudioNodeLike);
    noise.connect(filter);
    filter.connect(modGain);
    modGain.connect(env);
    env.connect(dest);

    noise.onended = () => disconnectAll([noise, lfo, lfoDepth, filter, modGain, env]);
    noise.start(t);
    lfo.start(t);
    noise.stop(t + 0.26);
    lfo.stop(t + 0.26);
  }

  /**
   * Vampire Bat #2: Crisp descending FM ultrasonic chirp/screech.
   */
  private synthBatScreech(ctx: AudioContextLike, dest: AudioNodeLike, jitter: number): void {
    const t = ctx.currentTime;
    const carrier = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const env = ctx.createGain();

    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(clampFreq(2750 * jitter), t);
    carrier.frequency.exponentialRampToValueAtTime(clampFreq(1120 * jitter), t + 0.14);

    mod.type = 'sine';
    mod.frequency.setValueAtTime(180, t);
    modGain.gain.setValueAtTime(340, t);

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.18, t + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);

    mod.connect(modGain);
    modGain.connect(carrier.frequency as unknown as AudioNodeLike);
    carrier.connect(env);
    env.connect(dest);

    carrier.onended = () => disconnectAll([carrier, mod, modGain, env]);
    carrier.start(t);
    mod.start(t);
    carrier.stop(t + 0.17);
    mod.stop(t + 0.17);
  }

  /**
   * Haunted Lantern #1: Resonant wrought-iron & shrine wood double ping.
   */
  private synthLanternKnock(ctx: AudioContextLike, dest: AudioNodeLike, jitter: number): void {
    const t = ctx.currentTime;
    const freqs = [420 * jitter, 845 * jitter];
    freqs.forEach((hz, idx) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const env = ctx.createGain();

      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(clampFreq(hz), t);
      osc.frequency.exponentialRampToValueAtTime(clampFreq(hz * 0.88), t + 0.16);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(clampFreq(hz), t);
      filter.Q.setValueAtTime(5.2, t);

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(idx === 0 ? 0.24 : 0.14, t + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);

      osc.connect(filter);
      filter.connect(env);
      env.connect(dest);

      osc.onended = () => disconnectAll([osc, filter, env]);
      osc.start(t);
      osc.stop(t + 0.21);
    });
  }

  /**
   * Haunted Lantern #2: Filtered soul-flame whoosh whose center frequency
   * rises subtly with the current combo count.
   */
  private synthFlameWhoosh(
    ctx: AudioContextLike,
    dest: AudioNodeLike,
    comboCount: number,
    jitter: number,
  ): void {
    const t = ctx.currentTime;
    const heat = Math.min(1, Math.max(0, (comboCount - 1) / 18));
    const baseHz = (680 + heat * 620) * jitter;

    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(clampFreq(baseHz * 0.65), t);
    filter.frequency.exponentialRampToValueAtTime(clampFreq(baseHz * 1.45), t + 0.18);
    filter.Q.setValueAtTime(2.4, t);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.28 + heat * 0.12, t + 0.045);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);

    noise.connect(filter);
    filter.connect(env);
    env.connect(dest);

    noise.onended = () => disconnectAll([noise, filter, env]);
    noise.start(t);
    noise.stop(t + 0.3);
  }

  /**
   * Haunted nocturnal arpeggio chime for milestone celebrations (520/666/888/1314/9999).
   */
  playMilestoneChime(milestone: number): boolean {
    const ready = this.ensureContext();
    if (!ready) return false;
    const { ctx, master } = ready;
    const t = ctx.currentTime;

    // D minor-9th haunted celesta sequence; 666 adds a deeper sub-octave bell
    const notes = milestone === 666 ? [293.66, 349.23, 440, 523.25, 659.25] : [329.63, 392, 493.88, 659.25];
    notes.forEach((hz, i) => {
      const start = t + i * 0.075;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = i === 0 && milestone === 666 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(hz, start);
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(0.18, start + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, start + 0.65);

      osc.connect(env);
      env.connect(master);
      osc.onended = () => disconnectAll([osc, env]);
      osc.start(start);
      osc.stop(start + 0.68);
    });
    return true;
  }

  /**
   * Short muted low buzz when rate-limit cooldown trips.
   */
  playCooldownBuzz(): boolean {
    const ready = this.ensureContext();
    if (!ready) return false;
    const { ctx, master } = ready;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145, t);
    osc.frequency.linearRampToValueAtTime(98, t + 0.18);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, t);

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.16, t + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);

    osc.connect(filter);
    filter.connect(env);
    env.connect(master);

    osc.onended = () => disconnectAll([osc, filter, env]);
    osc.start(t);
    osc.stop(t + 0.22);
    return true;
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.sharedNoiseBuffer = null;
    }
  }
}

export const sharedSoundEngine = new HauntedSoundEngine();

export function playThemeClickSound(
  profile: SoundProfile,
  comboCount = 1,
  variantOverride?: 0 | 1,
): boolean {
  return sharedSoundEngine.playThemeClick(profile, comboCount, variantOverride);
}

export function playMilestoneSound(milestone: number): boolean {
  return sharedSoundEngine.playMilestoneChime(milestone);
}

export function playCooldownSound(): boolean {
  return sharedSoundEngine.playCooldownBuzz();
}

export function setSoundMuted(muted: boolean): void {
  sharedSoundEngine.setMuted(muted);
}

export function isSoundMuted(): boolean {
  return sharedSoundEngine.isMuted();
}
