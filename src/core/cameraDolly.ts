import type { Vec3Like } from '../world/collision';

export interface CameraDollyPose {
  active: boolean;
  finished: boolean;
  position: Vec3Like;
  lookAt: Vec3Like;
}

/**
 * Smooth 0.36s cubic-in-out 3D camera dolly transitioning the player's view cleanly
 * into the glowing 3D desk CRT monitor before entering CCTV mode (and back out on exit).
 */
export class CameraDolly {
  private active = false;
  private elapsed = 0;
  private duration = 0.36;
  private fromPos: Vec3Like = { x: 0, y: 1.65, z: 0 };
  private toPos: Vec3Like = { x: 0, y: 1.15, z: 1.9 };
  private fromLook: Vec3Like = { x: 0, y: 1.15, z: 0 };
  private toLook: Vec3Like = { x: -2.2, y: 1.15, z: 1.5 };
  private onComplete: (() => void) | null = null;

  start(
    fromPos: Vec3Like,
    fromLook: Vec3Like,
    toPos: Vec3Like,
    toLook: Vec3Like,
    duration = 0.36,
    onComplete?: () => void,
  ): void {
    this.active = true;
    this.elapsed = 0;
    this.duration = Math.max(0.01, duration);
    this.fromPos = { ...fromPos };
    this.fromLook = { ...fromLook };
    this.toPos = { ...toPos };
    this.toLook = { ...toLook };
    this.onComplete = onComplete ?? null;
  }

  cancel(): void {
    this.active = false;
    this.onComplete = null;
  }

  isActive(): boolean {
    return this.active;
  }

  update(dt: number): CameraDollyPose {
    if (!this.active) {
      return {
        active: false,
        finished: false,
        position: this.toPos,
        lookAt: this.toLook,
      };
    }

    this.elapsed += Math.max(0, dt);
    const rawT = Math.min(1, this.elapsed / this.duration);
    // Cubic ease-in-out
    const t = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;

    const pos: Vec3Like = {
      x: this.fromPos.x + (this.toPos.x - this.fromPos.x) * t,
      y: this.fromPos.y + (this.toPos.y - this.fromPos.y) * t,
      z: this.fromPos.z + (this.toPos.z - this.fromPos.z) * t,
    };
    const look: Vec3Like = {
      x: this.fromLook.x + (this.toLook.x - this.fromLook.x) * t,
      y: this.fromLook.y + (this.toLook.y - this.fromLook.y) * t,
      z: this.fromLook.z + (this.toLook.z - this.fromLook.z) * t,
    };

    const finished = rawT >= 1;
    if (finished) {
      this.active = false;
      const cb = this.onComplete;
      this.onComplete = null;
      cb?.();
    }

    return { active: !finished, finished, position: pos, lookAt: look };
  }
}
