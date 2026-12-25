import type { Vec3Like } from '../world/collision';

export type KillerKind = 'stalker' | 'lurker' | 'mimic' | 'blackout';

export interface CatchFrameResult {
  active: boolean;
  finished: boolean;
  killer: KillerKind;
  targetLookAt: Vec3Like;
  shakeX: number;
  shakeY: number;
  fovDelta: number;
  glitch: number;
  damageFlash: number;
}

/**
 * Orchestrates the 0.78-second cinematic catch / jumpscare transition when an entity catches the player:
 * whips camera aim onto the monster's face, ramps FOV/vignette/glitch, and respects reducedMotion/flickerReduction.
 */
export class CatchSequence {
  private active = false;
  private elapsed = 0;
  private readonly duration = 0.78;
  private killer: KillerKind = 'stalker';
  private facePos: Vec3Like = { x: 0, y: 1.6, z: 0 };

  start(killer: KillerKind, entityPos: Vec3Like): void {
    this.active = true;
    this.elapsed = 0;
    this.killer = killer;
    const faceY = killer === 'lurker' ? 0.78 : killer === 'mimic' ? 1.0 : 1.78;
    this.facePos = { x: entityPos.x, y: entityPos.y + faceY, z: entityPos.z };
  }

  reset(): void {
    this.active = false;
    this.elapsed = 0;
  }

  isActive(): boolean {
    return this.active;
  }

  update(dt: number, reducedMotion: boolean, flickerReduction: boolean): CatchFrameResult {
    if (!this.active) {
      return {
        active: false,
        finished: false,
        killer: this.killer,
        targetLookAt: this.facePos,
        shakeX: 0,
        shakeY: 0,
        fovDelta: 0,
        glitch: 0,
        damageFlash: 0,
      };
    }

    this.elapsed += dt;
    const t = Math.min(1, this.elapsed / this.duration);
    const finished = this.elapsed >= this.duration;
    if (finished) {
      this.active = false;
    }

    const shakeAmp = reducedMotion ? 0 : (1 - t * 0.4) * 0.085;
    const shakeX = Math.sin(this.elapsed * 68) * shakeAmp;
    const shakeY = Math.cos(this.elapsed * 54) * shakeAmp;

    return {
      active: !finished,
      finished,
      killer: this.killer,
      targetLookAt: this.facePos,
      shakeX,
      shakeY,
      fovDelta: -14 * Math.sin(t * Math.PI * 0.5),
      glitch: flickerReduction ? 0 : Math.sin(t * Math.PI) * 1.1,
      damageFlash: flickerReduction ? t * 0.45 : Math.min(1, t * 1.35),
    };
  }
}
