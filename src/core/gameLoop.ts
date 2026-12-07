export interface FixedTimestepConfig {
  /** Fixed simulation step in seconds (default 1/60). */
  fixedDt?: number;
  /** Maximum frame delta in seconds to prevent spiral of death (default 0.1). */
  maxFrameDt?: number;
}

/**
 * Pure fixed-timestep accumulator decoupled from DOM/rAF for deterministic simulation and testing.
 */
export class FixedTimestepStepper {
  readonly fixedDt: number;
  readonly maxFrameDt: number;
  private accumulator = 0;
  private totalSimTime = 0;
  private tickCount = 0;

  constructor(config: FixedTimestepConfig = {}) {
    this.fixedDt = config.fixedDt ?? 1 / 60;
    this.maxFrameDt = config.maxFrameDt ?? 0.1;
  }

  /**
   * Advances the accumulator by rawFrameDt (clamped to maxFrameDt),
   * invoking onStep(fixedDt) for each completed simulation tick.
   * Returns the interpolation alpha in [0, 1) for rendering.
   */
  advance(rawFrameDt: number, onStep: (dt: number) => void): number {
    const clampedDt = Math.max(0, Math.min(rawFrameDt, this.maxFrameDt));
    this.accumulator += clampedDt;

    while (this.accumulator >= this.fixedDt) {
      onStep(this.fixedDt);
      this.accumulator -= this.fixedDt;
      this.totalSimTime += this.fixedDt;
      this.tickCount += 1;
    }

    return this.accumulator / this.fixedDt;
  }

  get elapsedSimTime(): number {
    return this.totalSimTime;
  }

  get ticks(): number {
    return this.tickCount;
  }

  reset(): void {
    this.accumulator = 0;
    this.totalSimTime = 0;
    this.tickCount = 0;
  }
}

export interface GameLoopCallbacks {
  onFixedUpdate: (dt: number) => void;
  onRender: (alpha: number, frameDt: number) => void;
}

/**
 * Browser requestAnimationFrame driver around FixedTimestepStepper.
 */
export class GameLoop {
  private readonly stepper: FixedTimestepStepper;
  private readonly callbacks: GameLoopCallbacks;
  private rafId: number | null = null;
  private lastTimestampMs = 0;
  private running = false;

  constructor(callbacks: GameLoopCallbacks, config?: FixedTimestepConfig) {
    this.callbacks = callbacks;
    this.stepper = new FixedTimestepStepper(config);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTimestampMs = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  stop(): void {
    if (!this.running) return;
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  isRunning(): boolean {
    return this.running;
  }

  get ticks(): number {
    return this.stepper.ticks;
  }

  private readonly tick = (nowMs: number): void => {
    if (!this.running) return;
    const frameDt = Math.max(0, (nowMs - this.lastTimestampMs) / 1000);
    this.lastTimestampMs = nowMs;

    const alpha = this.stepper.advance(frameDt, this.callbacks.onFixedUpdate);
    this.callbacks.onRender(alpha, frameDt);

    this.rafId = requestAnimationFrame(this.tick);
  };
}
