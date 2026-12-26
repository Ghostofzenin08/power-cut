import type { Vec3Like } from '../world/collision';
import { generateCorridorImpulseSamples } from './reverbImpulse';
import { occlusionToCutoffHz } from './spatialMath';

export type EntitySoundKind = 'stalker' | 'lurker' | 'mimic' | 'lightEater';

/**
 * Spatial Web Audio v2 Engine:
 * - Procedural stereo metallic-corridor ConvolverNode reverb bus
 * - Raycast acoustic occlusion low-pass filtering through closed steel doors & walls
 * - HRTF PannerNodes for 3D entities, generator hum, fluorescent ballast buzz, flares & horror stingers
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private recordDest: MediaStreamAudioDestinationNode | null = null;
  private overdriveCurve: Float32Array<ArrayBuffer> | null = null;
  private reverbSend: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private generatorGain: GainNode | null = null;
  private generatorPanner: PannerNode | null = null;
  private generatorOsc: OscillatorNode | null = null;
  private ballastGain: GainNode | null = null;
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
      if (typeof this.ctx.createMediaStreamDestination === 'function') {
        this.recordDest = this.ctx.createMediaStreamDestination();
        this.masterGain.connect(this.recordDest);
      }
      this.overdriveCurve = this.createOverdriveCurve(24);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      this.setupCorridorReverb(this.ctx, this.masterGain);
      this.setupDrone(this.ctx, this.masterGain);
      this.setupGeneratorHum(this.ctx, this.masterGain);
      this.setupFluorescentBallast(this.ctx, this.masterGain);
      this.initialized = true;
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
  }

  /** Exposes mixed game audio stream so rolling bodycam death clips include full horror audio. */
  getCaptureStream(): MediaStream | null {
    return this.recordDest?.stream ?? null;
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

  updateAtmosphere(
    tension: number,
    generatorRunning: boolean,
    generatorPos: Vec3Like,
    inLitRoom = false,
  ): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    if (this.droneGain && this.droneFilter) {
      const clamped = Math.max(0, Math.min(1, tension));
      this.droneGain.gain.setTargetAtTime(0.032 + clamped * 0.2, now, 0.12);
      this.droneFilter.frequency.setTargetAtTime(82 + clamped * 380, now, 0.12);
    }

    if (this.generatorGain && this.generatorPanner && this.generatorOsc) {
      this.generatorPanner.positionX.setValueAtTime(generatorPos.x, now);
      this.generatorPanner.positionY.setValueAtTime(generatorPos.y, now);
      this.generatorPanner.positionZ.setValueAtTime(generatorPos.z, now);
      this.generatorGain.gain.setTargetAtTime(generatorRunning ? 0.14 : 0, now, 0.18);
      this.generatorOsc.frequency.setTargetAtTime(generatorRunning ? 58 : 26, now, 0.45);
    }

    if (this.ballastGain) {
      this.ballastGain.gain.setTargetAtTime(generatorRunning && inLitRoom ? 0.022 : 0.002, now, 0.15);
    }
  }

  playFootstep(sprint: boolean, crouch: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Layer 1: Grit sole scrape
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = crouch ? 190 : sprint ? 390 : 280;
    filter.Q.value = 1.4;

    const gain = this.ctx.createGain();
    const peak = crouch ? 0.05 : sprint ? 0.2 : 0.12;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    if (this.reverbSend) gain.connect(this.reverbSend);
    src.start(now);
    src.stop(now + 0.12);

    // Layer 2: Heavy boot heel sub-thud
    const heel = this.ctx.createOscillator();
    heel.type = 'sine';
    heel.frequency.setValueAtTime(crouch ? 72 : sprint ? 112 : 90, now);
    heel.frequency.exponentialRampToValueAtTime(34, now + 0.075);
    const hGain = this.ctx.createGain();
    hGain.gain.setValueAtTime(crouch ? 0.04 : sprint ? 0.15 : 0.09, now);
    hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    heel.connect(hGain);
    hGain.connect(this.masterGain);
    heel.start(now);
    heel.stop(now + 0.09);
  }

  playHeartbeat(tension: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const peak = 0.06 + Math.max(0, Math.min(1, tension)) * 0.18;

    for (const [offset, freq, mult] of [
      [0, 62, 1.0],
      [0.16, 52, 0.72],
    ] as const) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(28, now + offset + 0.12);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.exponentialRampToValueAtTime(peak * mult, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.14);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.15);
    }
  }

  playBreathing(tension: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 520 + tension * 290;
    filter.Q.value = 3.2;

    const gain = this.ctx.createGain();
    const peak = 0.022 + tension * 0.065;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.24);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.74);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.78);
  }

  playSwitchClick(): void {
    this.playTone(1080, 440, 0.045, 'square', 0.085, true);
    this.playTone(320, 140, 0.06, 'triangle', 0.07, false);
  }

  /** Subtle mechanical hardware tick on menu hover. */
  playUiHover(): void {
    this.playTone(1420, 880, 0.018, 'triangle', 0.024, false);
  }

  /** Tactile analog switchgear clack on menu confirmation. */
  playUiConfirm(): void {
    this.playTone(640, 260, 0.048, 'square', 0.055, false);
    this.playTone(180, 85, 0.055, 'triangle', 0.075, false);
  }

  playDoorClunk(isOpen: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    // Heavy steel latch thump
    this.playTone(isOpen ? 175 : 135, 52, 0.19, 'triangle', 0.22, true);
    // Hydraulic air hiss
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = isOpen ? 1600 : 1100;
    hp.Q.value = 2.0;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.masterGain);
    if (this.reverbSend) gain.connect(this.reverbSend);
    src.start(now);
    src.stop(now + 0.25);
  }

  playLockerDoor(entering: boolean): void {
    this.playTone(entering ? 240 : 190, entering ? 110 : 88, 0.18, 'sawtooth', 0.08, true);
    this.playTone(620, 310, 0.06, 'square', 0.06, false);
  }

  /** Heavy multi-modal metallic bulkhead slam when the Stalker violently pounds a closed powered door. */
  playDoorPound(pos: Vec3Like, occlusion = 0): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const panner = this.createSpatialPanner(this.ctx, pos);
    const lpf = this.createOcclusionFilter(this.ctx, occlusion * 0.65);
    const atten = 1 - occlusion * 0.25;

    // 1. Sub-cabinet impact thump
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(104, now);
    sub.frequency.exponentialRampToValueAtTime(29, now + 0.34);
    const sGain = this.ctx.createGain();
    sGain.gain.setValueAtTime(0.46 * atten, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    sub.connect(sGain);
    sGain.connect(lpf);
    sub.start(now);
    sub.stop(now + 0.42);

    // 2. Inharmonic steel-plate modal resonator excited by impulse noise
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const modes: readonly [number, number, number][] = [
      [152, 8.5, 0.22],
      [274, 10.0, 0.16],
      [442, 12.0, 0.12],
      [715, 7.5, 0.15],
    ];
    for (const [freq, q, peak] of modes) {
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freq;
      bp.Q.value = q;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(peak * atten, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      src.connect(bp);
      bp.connect(g);
      g.connect(lpf);
    }

    // 3. Delayed loose bolt rattle (75ms after hit)
    const rattle = this.ctx.createBufferSource();
    rattle.buffer = this.noiseBuffer;
    const rBp = this.ctx.createBiquadFilter();
    rBp.type = 'bandpass';
    rBp.frequency.value = 1850;
    rBp.Q.value = 4.2;
    const rGain = this.ctx.createGain();
    rGain.gain.setValueAtTime(0.001, now + 0.06);
    rGain.gain.linearRampToValueAtTime(0.11 * atten, now + 0.085);
    rGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    rattle.connect(rBp);
    rBp.connect(rGain);
    rGain.connect(lpf);

    lpf.connect(panner);
    panner.connect(this.masterGain);
    if (this.reverbSend) panner.connect(this.reverbSend);

    src.start(now);
    src.stop(now + 0.36);
    rattle.start(now + 0.06);
    rattle.stop(now + 0.26);
  }

  /** Eerie AI Director micro-scare sounds (distant pipe groan, puddle drip, vent rattle). */
  playMicroScare(kind: 'pipe_groan' | 'water_drip' | 'vent_rattle', pos: Vec3Like): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const panner = this.createSpatialPanner(this.ctx, pos);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    if (kind === 'water_drip') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1180, now);
      osc.frequency.exponentialRampToValueAtTime(1650, now + 0.06);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    } else if (kind === 'pipe_groan') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(92, now);
      osc.frequency.exponentialRampToValueAtTime(54, now + 0.85);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    } else {
      osc.type = 'square';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.linearRampToValueAtTime(190, now + 0.14);
      gain.gain.setValueAtTime(0.075, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    }

    const lpf = this.ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = kind === 'water_drip' ? 4200 : 620;

    osc.connect(lpf);
    lpf.connect(gain);
    gain.connect(panner);
    panner.connect(this.masterGain);
    if (this.reverbSend) panner.connect(this.reverbSend);
    osc.start(now);
    osc.stop(now + 0.95);
  }

  playPickupChime(): void {
    this.playTone(580, 880, 0.12, 'sine', 0.11, true);
    this.playTone(880, 1180, 0.16, 'triangle', 0.06, true);
  }

  playStrobeDischarge(): void {
    if (!this.ctx || !this.masterGain) return;
    this.playTone(2200, 180, 0.28, 'sawtooth', 0.18, true);
    this.playTone(120, 42, 0.32, 'sine', 0.22, true);
  }

  playFlareIgnite(pos: Vec3Like): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const panner = this.createSpatialPanner(this.ctx, pos);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400, now);
    bp.frequency.exponentialRampToValueAtTime(900, now + 0.65);
    bp.Q.value = 1.8;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.22, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(panner);
    panner.connect(this.masterGain);
    if (this.reverbSend) panner.connect(this.reverbSend);
    src.start(now);
    src.stop(now + 0.75);
  }

  playBlackoutDrop(): void {
    this.playTone(145, 28, 0.95, 'sawtooth', 0.24, true);
    this.playTone(72, 24, 1.1, 'sine', 0.28, false);
  }

  /** Visceral bodycam-overloaded shriek + sub-bass chest impact + tape static tear on catch. */
  playCatchStinger(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const shaper = this.ctx.createWaveShaper();
    if (this.overdriveCurve) shaper.curve = this.overdriveCurve;
    shaper.oversample = '2x';

    const outGain = this.ctx.createGain();
    outGain.gain.setValueAtTime(0.55, now);
    outGain.gain.exponentialRampToValueAtTime(0.001, now + 0.78);
    shaper.connect(outGain);
    outGain.connect(this.masterGain);
    if (this.reverbSend) outGain.connect(this.reverbSend);

    // 1. Chest-rattling sub impact
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(110, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.55);
    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(0.45, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
    sub.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.7);

    // 2. Multi-formant inhuman shriek driven by overloaded noise + dissonant brass pair
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    for (const [f0, f1, q] of [
      [520, 890, 5.5],
      [1260, 1980, 6.2],
      [2550, 1420, 4.5],
    ] as const) {
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(f0, now);
      bp.frequency.exponentialRampToValueAtTime(f1, now + 0.45);
      bp.Q.value = q;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
      noise.connect(bp);
      bp.connect(g);
      g.connect(shaper);
    }
    noise.start(now);
    noise.stop(now + 0.74);

    for (const [f0, f1] of [
      [212, 168],
      [226, 179],
    ] as const) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f1, now + 0.65);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
      osc.connect(g);
      g.connect(shaper);
      osc.start(now);
      osc.stop(now + 0.72);
    }
  }

  /** Bone-dry joint snap + sudden vacuum drop when an entity locks rigid in direct light. */
  playFreezeCut(pos: Vec3Like, occlusion = 0): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const panner = this.createSpatialPanner(this.ctx, pos);
    const lpf = this.createOcclusionFilter(this.ctx, occlusion);
    const atten = 1 - occlusion * 0.42;

    // Dry skeletal crack transient
    const crack = this.ctx.createBufferSource();
    crack.buffer = this.noiseBuffer;
    const cBp = this.ctx.createBiquadFilter();
    cBp.type = 'bandpass';
    cBp.frequency.setValueAtTime(1650, now);
    cBp.frequency.exponentialRampToValueAtTime(420, now + 0.09);
    cBp.Q.value = 3.6;
    const cGain = this.ctx.createGain();
    cGain.gain.setValueAtTime(0.32 * atten, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    crack.connect(cBp);
    cBp.connect(cGain);
    cGain.connect(lpf);

    // Sudden hollow sub drop
    const thud = this.ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(112, now);
    thud.frequency.exponentialRampToValueAtTime(36, now + 0.16);
    const tGain = this.ctx.createGain();
    tGain.gain.setValueAtTime(0.2 * atten, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    thud.connect(tGain);
    tGain.connect(lpf);

    lpf.connect(panner);
    panner.connect(this.masterGain);
    if (this.reverbSend) panner.connect(this.reverbSend);
    crack.start(now);
    crack.stop(now + 0.14);
    thud.start(now);
    thud.stop(now + 0.2);
  }

  /** Eerie sudden scrape-whoosh + ballast snap when a threat lunges during a light flicker. */
  playFlickerSnap(pos: Vec3Like, occlusion = 0): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const panner = this.createSpatialPanner(this.ctx, pos);
    const lpf = this.createOcclusionFilter(this.ctx, occlusion);
    const atten = 1 - occlusion * 0.35;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(460, now);
    bp.frequency.exponentialRampToValueAtTime(2100, now + 0.14);
    bp.Q.value = 2.4;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24 * atten, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(lpf);
    lpf.connect(panner);
    panner.connect(this.masterGain);
    if (this.reverbSend) panner.connect(this.reverbSend);
    src.start(now);
    src.stop(now + 0.24);
  }

  playEntityStep(kind: EntitySoundKind, pos: Vec3Like, occlusion = 0): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const panner = this.createSpatialPanner(this.ctx, pos);
    const lpf = this.createOcclusionFilter(this.ctx, occlusion);
    const atten = 1 - occlusion * 0.42;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    const nGain = this.ctx.createGain();

    if (kind === 'stalker') {
      // Wet heavy stride + subtle floor grit scrape
      bp.frequency.value = 340;
      bp.Q.value = 1.6;
      nGain.gain.setValueAtTime(0.22 * atten, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      const heel = this.ctx.createOscillator();
      heel.type = 'sine';
      heel.frequency.setValueAtTime(86, now);
      heel.frequency.exponentialRampToValueAtTime(30, now + 0.13);
      const hGain = this.ctx.createGain();
      hGain.gain.setValueAtTime(0.26 * atten, now);
      hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      heel.connect(hGain);
      hGain.connect(lpf);
      heel.start(now);
      heel.stop(now + 0.16);
    } else if (kind === 'lurker') {
      // Rapid dry insectoid claw clicks
      bp.frequency.value = 2150;
      bp.Q.value = 4.2;
      nGain.gain.setValueAtTime(0.18 * atten, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    } else if (kind === 'mimic') {
      // Heavy dragged wood/steel crate scrape across concrete
      bp.frequency.setValueAtTime(420, now);
      bp.frequency.linearRampToValueAtTime(680, now + 0.16);
      bp.Q.value = 3.2;
      nGain.gain.setValueAtTime(0.16 * atten, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    } else {
      // High-voltage corona crackle
      bp.frequency.value = 3100;
      bp.Q.value = 2.8;
      nGain.gain.setValueAtTime(0.14 * atten, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    }

    src.connect(bp);
    bp.connect(nGain);
    nGain.connect(lpf);
    lpf.connect(panner);
    panner.connect(this.masterGain);
    if (this.reverbSend) panner.connect(this.reverbSend);
    src.start(now);
    src.stop(now + 0.2);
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
    withReverb = false,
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
    if (withReverb && this.reverbSend) {
      gain.connect(this.reverbSend);
    }
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private createOcclusionFilter(ctx: AudioContext, occlusion: number): BiquadFilterNode {
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = occlusionToCutoffHz(occlusion);
    lpf.Q.value = 0.85;
    return lpf;
  }

  private createSpatialPanner(ctx: AudioContext, pos: Vec3Like): PannerNode {
    const panner = ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 1.6;
    panner.maxDistance = 26;
    panner.rolloffFactor = 1.3;
    panner.positionX.setValueAtTime(pos.x, ctx.currentTime);
    panner.positionY.setValueAtTime(pos.y + 1.0, ctx.currentTime);
    panner.positionZ.setValueAtTime(pos.z, ctx.currentTime);
    return panner;
  }

  private setupCorridorReverb(ctx: AudioContext, dest: AudioNode): void {
    const { left, right } = generateCorridorImpulseSamples(ctx.sampleRate, 1.45);
    const irBuffer = ctx.createBuffer(2, left.length, ctx.sampleRate);
    irBuffer.getChannelData(0).set(left);
    irBuffer.getChannelData(1).set(right);

    const convolver = ctx.createConvolver();
    convolver.buffer = irBuffer;

    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.34;
    this.reverbSend.connect(convolver);
    convolver.connect(dest);
  }

  private setupDrone(ctx: AudioContext, dest: AudioNode): void {
    const oscA = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscA.frequency.value = 37;

    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.value = 40.5;

    this.droneFilter = ctx.createBiquadFilter();
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.value = 92;

    this.droneGain = ctx.createGain();
    this.droneGain.gain.value = 0.032;

    oscA.connect(this.droneFilter);
    oscB.connect(this.droneFilter);
    this.droneFilter.connect(this.droneGain);
    this.droneGain.connect(dest);

    oscA.start();
    oscB.start();
  }

  private setupGeneratorHum(ctx: AudioContext, dest: AudioNode): void {
    this.generatorOsc = ctx.createOscillator();
    this.generatorOsc.type = 'sawtooth';
    this.generatorOsc.frequency.value = 58;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 180;

    this.generatorGain = ctx.createGain();
    this.generatorGain.gain.value = 0.14;

    this.generatorPanner = this.createSpatialPanner(ctx, { x: 12.2, y: 0.9, z: -6.0 });
    this.generatorOsc.connect(filter);
    filter.connect(this.generatorGain);
    this.generatorGain.connect(this.generatorPanner);
    this.generatorPanner.connect(dest);
    this.generatorOsc.start();
  }

  private setupFluorescentBallast(ctx: AudioContext, dest: AudioNode): void {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 120;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 120;
    filter.Q.value = 6.0;

    this.ballastGain = ctx.createGain();
    this.ballastGain.gain.value = 0.002;

    osc.connect(filter);
    filter.connect(this.ballastGain);
    this.ballastGain.connect(dest);
    osc.start();
  }

  private createOverdriveCurve(drive: number): Float32Array<ArrayBuffer> {
    const samples = 512;
    const curve = new Float32Array(new ArrayBuffer(samples * 4));
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = Math.tanh(x * drive);
    }
    return curve;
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
