export interface MicSampleEvaluation {
  /** Normalized loudness in [0, 1] after noise-floor gating */
  level: number;
  /** Estimated sound pressure readout for diegetic bodycam HUD (32..105 dB) */
  decibels: number;
  /** True when the player's voice/gasp crosses the threat alert threshold */
  triggered: boolean;
  /** Acoustic attraction radius in meters when triggered */
  noiseRadius: number;
  /** Relative intensity [0.4..1.4] for NoiseSystem */
  noiseIntensity: number;
}

export interface MicMeterOptions {
  /** RMS threshold considered quiet ambient room noise (default 0.032) */
  noiseFloor?: number;
  /** Normalized trigger threshold in [0, 1] that alerts nearby threats (default 0.28) */
  triggerThreshold?: number;
  /** Minimum seconds between emitted voice spikes (default 0.45) */
  cooldownSeconds?: number;
}

/**
 * Pure deterministic evaluator turning raw microphone RMS amplitude into
 * decibel readouts, smoothed VU levels, and Stalker/Lurker acoustic alerts.
 */
export class MicNoiseMeter {
  private readonly noiseFloor: number;
  private readonly triggerThreshold: number;
  private readonly cooldownSeconds: number;

  private smoothedLevel = 0;
  private peakDb = 34;
  private cooldown = 0;

  constructor(options: MicMeterOptions = {}) {
    this.noiseFloor = options.noiseFloor ?? 0.032;
    this.triggerThreshold = options.triggerThreshold ?? 0.28;
    this.cooldownSeconds = options.cooldownSeconds ?? 0.45;
  }

  reset(): void {
    this.smoothedLevel = 0;
    this.peakDb = 34;
    this.cooldown = 0;
  }

  getPeakDecibels(): number {
    return this.peakDb;
  }

  evaluate(rms: number, dt: number): MicSampleEvaluation {
    const safeDt = Math.max(0, dt);
    if (this.cooldown > 0) {
      this.cooldown = Math.max(0, this.cooldown - safeDt);
    }

    const clampedRms = Number.isFinite(rms) ? Math.max(0, Math.min(1, rms)) : 0;
    const gated = Math.max(0, clampedRms - this.noiseFloor) / Math.max(0.05, 0.34 - this.noiseFloor);
    const instantLevel = Math.max(0, Math.min(1, Math.pow(gated, 0.78)));

    // Fast attack so sudden screams trigger immediately, smooth decay for VU readability
    const blend = instantLevel > this.smoothedLevel ? Math.min(1, safeDt * 24) : Math.min(1, safeDt * 7.5);
    this.smoothedLevel += (instantLevel - this.smoothedLevel) * blend;

    const decibels = Math.round(34 + Math.max(instantLevel, this.smoothedLevel) * 68);
    if (decibels > this.peakDb) {
      this.peakDb = decibels;
    }

    const overThreshold = instantLevel >= this.triggerThreshold;
    let triggered = false;
    if (overThreshold && this.cooldown <= 0) {
      triggered = true;
      this.cooldown = this.cooldownSeconds;
    }

    const loudSpan = Math.max(
      0,
      (instantLevel - this.triggerThreshold) / Math.max(0.05, 1 - this.triggerThreshold),
    );
    const noiseRadius = 8.5 + loudSpan * 13.5; // 8.5m gasp -> 22m full scream across wings
    const noiseIntensity = 0.75 + loudSpan * 0.65;

    return {
      level: this.smoothedLevel,
      decibels,
      triggered,
      noiseRadius,
      noiseIntensity,
    };
  }
}

export type MicCaptureState = 'off' | 'requesting' | 'active' | 'denied' | 'unsupported';

/**
 * Browser Web Audio microphone listener feeding real-time RMS samples into MicNoiseMeter.
 * Degrades gracefully when permission is denied or MediaDevices are unavailable.
 */
export class LiveMicCapture {
  readonly meter = new MicNoiseMeter();
  private state: MicCaptureState = 'off';
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private timeDomain: Float32Array<ArrayBuffer> | null = null;

  getStatus(): MicCaptureState {
    return this.state;
  }

  isActive(): boolean {
    return this.state === 'active' && this.analyser !== null;
  }

  async enable(): Promise<MicCaptureState> {
    if (this.state === 'active') return 'active';
    const nav = typeof navigator !== 'undefined' ? (navigator as Partial<Navigator>) : undefined;
    const mediaDevices = nav?.mediaDevices;
    if (!mediaDevices || typeof window === 'undefined' || !('AudioContext' in window)) {
      this.state = 'unsupported';
      return this.state;
    }

    this.state = 'requesting';
    try {
      const stream = await mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: false,
        },
        video: false,
      });
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.25;
      source.connect(analyser);

      this.stream = stream;
      this.ctx = ctx;
      this.source = source;
      this.analyser = analyser;
      this.timeDomain = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
      this.meter.reset();
      this.state = 'active';
      return 'active';
    } catch {
      this.disable();
      this.state = 'denied';
      return 'denied';
    }
  }

  disable(): void {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    this.source?.disconnect();
    this.source = null;
    this.analyser = null;
    this.timeDomain = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
    this.meter.reset();
    this.state = 'off';
  }

  sample(dt: number): MicSampleEvaluation {
    if (!this.isActive() || !this.analyser || !this.timeDomain) {
      return {
        level: 0,
        decibels: 34,
        triggered: false,
        noiseRadius: 0,
        noiseIntensity: 0,
      };
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }

    this.analyser.getFloatTimeDomainData(this.timeDomain);
    let sumSq = 0;
    for (let i = 0; i < this.timeDomain.length; i++) {
      const s = this.timeDomain[i] ?? 0;
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, this.timeDomain.length));
    return this.meter.evaluate(rms, dt);
  }
}
