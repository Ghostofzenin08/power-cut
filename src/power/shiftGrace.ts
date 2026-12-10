/**
 * Manages the shift-start grace period so players can read the first training prompt
 * and orient themselves before generator fuel starts draining.
 */
export class ShiftGraceTimer {
  private remainingSeconds: number;

  constructor(durationSeconds = 5.0) {
    this.remainingSeconds = Math.max(0, durationSeconds);
  }

  isActive(): boolean {
    return this.remainingSeconds > 0;
  }

  getRemaining(): number {
    return this.remainingSeconds;
  }

  cancel(): void {
    this.remainingSeconds = 0;
  }

  reset(durationSeconds = 5.0): void {
    this.remainingSeconds = Math.max(0, durationSeconds);
  }

  update(dt: number): void {
    if (this.remainingSeconds > 0) {
      this.remainingSeconds = Math.max(0, this.remainingSeconds - Math.max(0, dt));
    }
  }
}
