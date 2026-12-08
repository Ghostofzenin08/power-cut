export interface TutorialSignals {
  moved: boolean;
  usedFlashlight: boolean;
  interacted: boolean;
  frozeEntity: boolean;
}

/**
 * Pure onboarding state machine for Night 1.
 * Teaches movement, flashlight, interaction, freeze-in-light rule, and escape objective.
 */
export class TutorialManager {
  private step = 0;
  private stepTimer = 0;
  private enabled: boolean;

  constructor(enabled = true) {
    this.enabled = enabled;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) {
      this.step = 0;
      this.stepTimer = 0;
    }
  }

  reset(enabled = true): void {
    this.enabled = enabled;
    this.step = 0;
    this.stepTimer = 0;
  }

  update(dt: number, signals: TutorialSignals): void {
    if (!this.enabled || this.step >= 4) return;
    this.stepTimer += dt;

    if (this.step === 0 && signals.moved && signals.usedFlashlight) {
      this.step = 1;
      this.stepTimer = 0;
    } else if (this.step === 1 && (signals.interacted || this.stepTimer > 14)) {
      this.step = 2;
      this.stepTimer = 0;
    } else if (this.step === 2 && (signals.frozeEntity || this.stepTimer > 14)) {
      this.step = 3;
      this.stepTimer = 0;
    } else if (this.step === 3 && this.stepTimer > 16) {
      this.step = 4;
    }
  }

  getCurrentPrompt(): string | null {
    if (!this.enabled || this.step >= 4) return null;
    switch (this.step) {
      case 0:
        return 'TRAINING 1/4: Move with [WASD] and toggle your Flashlight with [F]';
      case 1:
        return 'TRAINING 2/4: Press [E] on doors, wall light switches, and glowing pickups';
      case 2:
        return 'CORE RULE: Entities freeze in light and hunt in darkness — watch your Power Load!';
      case 3:
        return 'OBJECTIVE: Grab Lab Keycard & Fuses, restore the Generator Bay Breaker, then exit North';
      default:
        return null;
    }
  }

  getStepIndex(): number {
    return this.step;
  }
}
