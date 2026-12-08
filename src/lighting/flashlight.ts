export interface FlashlightConfig {
  /** Maximum battery capacity (default 100). */
  maxBattery?: number;
  /** Drain rate per second when on (default 1.0 -> 100s runtime). */
  drainPerSecond?: number;
  /** Battery percentage threshold below which flicker begins (default 20). */
  flickerThreshold?: number;
  /** Effective beam range in meters (default 14). */
  range?: number;
  /** Half-angle of the cone in radians (default ~19 deg). */
  halfAngleRad?: number;
}

/**
 * Pure simulation state for the player's flashlight.
 * Handles battery drain, low-battery flicker, and deterministic beam intensity.
 */
export class Flashlight {
  readonly maxBattery: number;
  readonly drainPerSecond: number;
  readonly flickerThreshold: number;
  readonly range: number;
  readonly halfAngleRad: number;
  readonly cosHalfAngle: number;

  private enabled = false;
  private battery: number;
  private flickerClock = 0;
  private currentIntensity = 0;
  flickerReduction = false;

  constructor(config: FlashlightConfig = {}) {
    this.maxBattery = config.maxBattery ?? 100;
    this.drainPerSecond = config.drainPerSecond ?? 1.0;
    this.flickerThreshold = config.flickerThreshold ?? 20;
    this.range = config.range ?? 14;
    this.halfAngleRad = config.halfAngleRad ?? (19 * Math.PI) / 180;
    this.cosHalfAngle = Math.cos(this.halfAngleRad);
    this.battery = this.maxBattery;
  }

  toggle(): boolean {
    if (!this.enabled && this.battery <= 0) {
      this.enabled = false;
      return false;
    }
    this.enabled = !this.enabled;
    return this.enabled;
  }

  setEnabled(value: boolean): void {
    this.enabled = value && this.battery > 0;
  }

  recharge(amount: number): void {
    this.battery = Math.min(this.maxBattery, Math.max(0, this.battery + amount));
  }

  update(dt: number): void {
    if (!this.enabled || this.battery <= 0) {
      this.enabled = false;
      this.currentIntensity = 0;
      return;
    }

    this.battery = Math.max(0, this.battery - this.drainPerSecond * dt);
    if (this.battery <= 0) {
      this.enabled = false;
      this.currentIntensity = 0;
      return;
    }

    if (this.battery <= this.flickerThreshold) {
      const ratio = this.battery / this.flickerThreshold;
      if (this.flickerReduction) {
        // Photosensitivity-safe smooth dim instead of rapid strobing
        this.currentIntensity = 0.35 + 0.65 * ratio;
      } else {
        this.flickerClock += dt;
        const wave =
          Math.sin(this.flickerClock * 23.0) * 0.45 +
          Math.sin(this.flickerClock * 51.7) * 0.35 +
          Math.cos(this.flickerClock * 11.3) * 0.2;
        const threshold = -0.35 * ratio;
        this.currentIntensity = wave < threshold ? 0.0 : 0.45 + 0.55 * ratio;
      }
    } else {
      this.currentIntensity = 1.0;
    }
  }

  get isOn(): boolean {
    return this.enabled && this.battery > 0;
  }

  /** Whether the beam is currently emitting enough light to freeze entities. */
  get isEmittingLight(): boolean {
    return this.isOn && this.currentIntensity >= 0.25;
  }

  get intensity(): number {
    return this.currentIntensity;
  }

  get batteryLevel(): number {
    return this.battery;
  }

  get batteryPercent(): number {
    return (this.battery / this.maxBattery) * 100;
  }
}
