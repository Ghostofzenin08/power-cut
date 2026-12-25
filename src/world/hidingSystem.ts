import type { Vec3Like } from './collision';

export interface LockerDef {
  id: string;
  label: string;
  x: number;
  z: number;
  facingYaw: number;
}

export interface HidingState {
  hiding: boolean;
  lockerId: string | null;
  cameraPos: Vec3Like;
  cameraYaw: number;
  holdingBreath: boolean;
}

/**
 * Pure deterministic Maintenance Locker hiding controller.
 * Allows the player to duck inside slatted steel lockers ([E]) to break enemy tracking
 * while peeking through horizontal vents and optionally holding breath ([Shift]).
 */
export class HidingSystem {
  private activeLocker: LockerDef | null = null;
  private returnPos: Vec3Like = { x: 0, y: 0, z: 0 };
  private holdingBreath = false;

  reset(): void {
    this.activeLocker = null;
    this.holdingBreath = false;
  }

  isHiding(): boolean {
    return this.activeLocker !== null;
  }

  getActiveLocker(): LockerDef | null {
    return this.activeLocker;
  }

  enter(locker: LockerDef, playerFeetPos: Vec3Like): void {
    this.activeLocker = locker;
    this.returnPos = { x: playerFeetPos.x, y: playerFeetPos.y, z: playerFeetPos.z };
    this.holdingBreath = false;
  }

  exit(): Vec3Like {
    const out = { ...this.returnPos };
    this.activeLocker = null;
    this.holdingBreath = false;
    return out;
  }

  setHoldingBreath(active: boolean): void {
    this.holdingBreath = this.activeLocker !== null && active;
  }

  getState(): HidingState {
    if (!this.activeLocker) {
      return {
        hiding: false,
        lockerId: null,
        cameraPos: { x: 0, y: 0, z: 0 },
        cameraYaw: 0,
        holdingBreath: false,
      };
    }

    // Look outward along the locker's local +Z facing direction (camera forward is -Z, so add PI)
    const lookOutYaw = this.activeLocker.facingYaw + Math.PI;
    const fwdX = -Math.sin(lookOutYaw);
    const fwdZ = -Math.cos(lookOutYaw);

    return {
      hiding: true,
      lockerId: this.activeLocker.id,
      cameraPos: {
        x: this.activeLocker.x + fwdX * 0.24,
        y: 1.56,
        z: this.activeLocker.z + fwdZ * 0.24,
      },
      cameraYaw: lookOutYaw,
      holdingBreath: this.holdingBreath,
    };
  }
}
