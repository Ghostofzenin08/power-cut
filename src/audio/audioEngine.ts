import type { Vec3Like } from '../world/collision';

export type EntitySoundKind = 'stalker' | 'lurker' | 'mimic' | 'lightEater';

/**
 * Procedural Web Audio API spatial sound engine.
 * Uses HRTF PannerNodes for 3D entity cues, generator hum, footsteps, breathing, and dynamic tension music.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private generatorGain: GainNode | null = null;
  private generatorPanner: PannerNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private masterVolume = 0.75;
  private muted = false;
  private initialized = false;

  /** Initializes AudioContext on a user gesture (safe to call repeatedly). */
  resume(): void {
    if (!this.initialized && typeof window !== 'undefined' && 'AudioContext' in window) {
      this.ctx = new AudioContext();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
      this.masterGain.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      this.setupDrone(this.ctx, this.masterGain);
      this.setupGeneratorHum(this.ctx, this.masterGain);
      this.initialized = true;
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
  }

  setVolume(volume: number): void {
    this.masterVolume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.masterVolume,
        this.ctx.currentTime,
        0.04,
      );
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.setVolume(this.masterVolume);
  }

  updateListener(pos: Vec3Like, lookDir: Vec3Like): void {
    if (!this.ctx) return;
    const listener = this.ctx.listener;
    const now = this.ctx.currentTime;

    if ('positionX' in listener) {
      listener.positionX.setValueAtTime(pos.x, now);
      listener.positionY.setValueAtTime(pos.y, now);
      listener.positionZ.setValueAtTime(pos.z, now);
      listener.forwardX.setValueAtTime(lookDir.x, now);
      listener.forwardY.setValueAtTime(lookDir.y, now);
      listener.forwardZ.setValueAtTime(lookDir.z, now);
      listener.upX.setValueAtTime(0, now);
      listener.upY.setValueAtTime(1, now);
      listener.upZ.setValueAtTime(0, now);
    }
  }

  updateAtmosphere(tension: number, generatorRunning: boolean, generatorPos: Vec3Like): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    if (this.droneGain && this.droneFilter) {
      const clamped = Math.max(0, Math.min(1, tension));
      this.droneGain.gain.setTargetAtTime(0.035 + clamped * 0.19, now, 0.12);
      this.droneFilter.frequency.setTargetAtTime(85 + clamped * 360, now, 0.12);
    }

    if (this.generatorGain && this.generatorPanner) {
      this.generatorPanner.positionX.setValueAtTime(generatorPos.x, now);
      this.generatorPanner.positionY.setValueAtTime(generatorPos.y, now);
      this.generatorPanner.positionZ.setValueAtTime(generatorPos.z, now);
      this.generatorGain.gain.setTargetAtTime(generatorRunning ? 0.14 : 0, now, 0.15);
    }
  }

  playFootstep(sprint: boolean, crouch: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = crouch ? 180 : sprint ? 320 : 240;
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    const peak = crouch ? 0.06 : sprint ? 0.18 : 0.11;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.12);
  }

  playBreathing(tension: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 520 + tension * 280;
    filter.Q.value = 3.2;

    const gain = this.ctx.createGain();
    const peak = 0.025 + tension * 0.065;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.78);
  }

  playSwitchClick(): void {
    this.playTone(920, 420, 0.055, 'square', 0.09);
  }

  playDoorClunk(isOpen: boolean): void {
    this.playTone(isOpen ? 160 : 120, 65, 0.16, 'triangle', 0.18);
  }

  playPickupChime(): void {
    this.playTone(580, 880, 0.14, 'sine', 0.12);
  }

  playFreezeCut(pos: Vec3Like): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const panner = this.createSpatialPanner(this.ctx, pos);

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.14);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(gain);
    gain.connect(panner);
    panner.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  playEntityStep(kind: EntitySoundKind, pos: Vec3Like): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const panner = this.createSpatialPanner(this.ctx, pos);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    if (kind === 'stalker') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(95, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    } else if (kind === 'lurker') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.08);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    } else if (kind === 'mimic') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.linearRampToValueAtTime(185, now + 0.12);
      gain.gain.setValueAtTime(0.13, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(320, now + 0.18);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    }

    osc.connect(gain);
    gain.connect(panner);
    panner.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
    this.initialized = false;
  }

  private playTone(
    startFreq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    peakGain: number,
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(peakGain, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private createSpatialPanner(ctx: AudioContext, pos: Vec3Like): PannerNode {
    const panner = ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 1.6;
    panner.maxDistance = 24;
    panner.rolloffFactor = 1.35;
    panner.positionX.setValueAtTime(pos.x, ctx.currentTime);
    panner.positionY.setValueAtTime(pos.y + 1.0, ctx.currentTime);
    panner.positionZ.setValueAtTime(pos.z, ctx.currentTime);
    return panner;
  }

  private setupDrone(ctx: AudioContext, dest: AudioNode): void {
    const oscA = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscA.frequency.value = 38;

    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.value = 41.5;

    this.droneFilter = ctx.createBiquadFilter();
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.value = 95;

    this.droneGain = ctx.createGain();
    this.droneGain.gain.value = 0.035;

    oscA.connect(this.droneFilter);
    oscB.connect(this.droneFilter);
    this.droneFilter.connect(this.droneGain);
    this.droneGain.connect(dest);

    oscA.start();
    oscB.start();
  }

  private setupGeneratorHum(ctx: AudioContext, dest: AudioNode): void {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 58;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 180;

    this.generatorGain = ctx.createGain();
    this.generatorGain.gain.value = 0.14;

    this.generatorPanner = this.createSpatialPanner(ctx, { x: 12.2, y: 0.9, z: -6.0 });
    osc.connect(filter);
    filter.connect(this.generatorGain);
    this.generatorGain.connect(this.generatorPanner);
    this.generatorPanner.connect(dest);
    osc.start();
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }
}
