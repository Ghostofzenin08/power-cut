import type { InputSnapshot } from '../core/input';
import {
  canOccupyHeight,
  resolveHorizontalCollision,
  type AABBCollider,
  type Vec3Like,
} from '../world/collision';

export interface PlayerConfig {
  radius?: number;
  standingHeight?: number;
  crouchHeight?: number;
  standingEyeHeight?: number;
  crouchEyeHeight?: number;
  walkSpeed?: number;
  sprintSpeed?: number;
  crouchSpeed?: number;
  sensitivity?: number;
  headBobEnabled?: boolean;
}

export interface PlayerPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Deterministic first-person player simulation with sliding collision,
 * crouch clearance checking, and optional head bob.
 */
export class PlayerController {
  readonly radius: number;
  readonly standingHeight: number;
  readonly crouchHeight: number;
  readonly standingEyeHeight: number;
  readonly crouchEyeHeight: number;
  readonly walkSpeed: number;
  readonly sprintSpeed: number;
  readonly crouchSpeed: number;
  sensitivity: number;
  headBobEnabled: boolean;

  private prev: PlayerPose;
  private curr: PlayerPose;
  private eyeHeight: number;
  private prevEyeHeight: number;
  private isCrouching = false;
  private stamina = 100;
  private readonly maxStamina = 100;
  private exhausted = false;
  private bobPhase = 0;
  private bobAmount = 0;
  private prevBobAmount = 0;

  constructor(
    spawn: { x: number; y?: number; z: number; yaw?: number },
    config: PlayerConfig = {},
  ) {
    this.radius = config.radius ?? 0.35;
    this.standingHeight = config.standingHeight ?? 1.8;
    this.crouchHeight = config.crouchHeight ?? 1.15;
    this.standingEyeHeight = config.standingEyeHeight ?? 1.65;
    this.crouchEyeHeight = config.crouchEyeHeight ?? 1.0;
    this.walkSpeed = config.walkSpeed ?? 3.4;
    this.sprintSpeed = config.sprintSpeed ?? 5.4;
    this.crouchSpeed = config.crouchSpeed ?? 1.85;
    this.sensitivity = config.sensitivity ?? 0.0022;
    this.headBobEnabled = config.headBobEnabled ?? true;

    const startPose: PlayerPose = {
      x: spawn.x,
      y: spawn.y ?? 0,
      z: spawn.z,
      yaw: spawn.yaw ?? 0,
      pitch: 0,
    };
    this.prev = { ...startPose };
    this.curr = { ...startPose };
    this.eyeHeight = this.standingEyeHeight;
    this.prevEyeHeight = this.standingEyeHeight;
  }

  update(dt: number, input: InputSnapshot, colliders: readonly AABBCollider[]): void {
    this.prev = { ...this.curr };
    this.prevEyeHeight = this.eyeHeight;
    this.prevBobAmount = this.bobAmount;

    // Look rotation
    this.curr.yaw -= input.lookDeltaX * this.sensitivity;
    const maxPitch = Math.PI / 2 - 0.06;
    this.curr.pitch = Math.max(
      -maxPitch,
      Math.min(maxPitch, this.curr.pitch - input.lookDeltaY * this.sensitivity),
    );

    // Crouch state with overhead clearance check
    if (input.crouch) {
      this.isCrouching = true;
    } else if (this.isCrouching) {
      const clearToStand = canOccupyHeight(
        this.curr.x,
        this.curr.z,
        this.radius,
        this.curr.y,
        this.standingHeight,
        colliders,
      );
      if (clearToStand) {
        this.isCrouching = false;
      }
    }

    const activeHeight = this.isCrouching ? this.crouchHeight : this.standingHeight;
    const targetEye = this.isCrouching ? this.crouchEyeHeight : this.standingEyeHeight;
    this.eyeHeight = lerp(this.eyeHeight, targetEye, Math.min(1, dt * 12));

    // Horizontal movement & stamina
    const fwdX = -Math.sin(this.curr.yaw);
    const fwdZ = -Math.cos(this.curr.yaw);
    const rightX = Math.cos(this.curr.yaw);
    const rightZ = -Math.sin(this.curr.yaw);

    const moveLen = Math.hypot(input.moveX, input.moveY);
    const normX = moveLen > 1 ? input.moveX / moveLen : input.moveX;
    const normY = moveLen > 1 ? input.moveY / moveLen : input.moveY;
    const wantsSprint = input.sprint && !this.isCrouching && !this.exhausted && moveLen > 0.1;

    if (wantsSprint) {
      this.stamina = Math.max(0, this.stamina - 28 * dt);
      if (this.stamina === 0) {
        this.exhausted = true;
      }
    } else {
      const regen = this.isCrouching ? 24 : 18;
      this.stamina = Math.min(this.maxStamina, this.stamina + regen * dt);
      if (this.exhausted && this.stamina >= 25) {
        this.exhausted = false;
      }
    }

    const speed = this.isCrouching
      ? this.crouchSpeed
      : wantsSprint
        ? this.sprintSpeed
        : this.walkSpeed;

    const targetX = this.curr.x + (fwdX * normY + rightX * normX) * speed * dt;
    const targetZ = this.curr.z + (fwdZ * normY + rightZ * normX) * speed * dt;

    const resolved = resolveHorizontalCollision(
      targetX,
      targetZ,
      this.radius,
      this.curr.y,
      this.curr.y + activeHeight,
      colliders,
    );

    const actualDx = resolved.x - this.curr.x;
    const actualDz = resolved.z - this.curr.z;
    const actualSpeed = dt > 0 ? Math.hypot(actualDx, actualDz) / dt : 0;

    this.curr.x = resolved.x;
    this.curr.z = resolved.z;

    // Head bob
    if (this.headBobEnabled && actualSpeed > 0.2) {
      const bobFreq = this.isCrouching ? 7.0 : input.sprint ? 12.5 : 9.5;
      this.bobPhase += dt * bobFreq;
      const amplitude = this.isCrouching ? 0.025 : input.sprint ? 0.055 : 0.038;
      this.bobAmount = Math.sin(this.bobPhase) * amplitude * Math.min(1, actualSpeed / speed);
    } else {
      this.bobAmount = lerp(this.bobAmount, 0, Math.min(1, dt * 10));
    }
  }

  getFeetPosition(): Vec3Like {
    return { x: this.curr.x, y: this.curr.y, z: this.curr.z };
  }

  getEyePosition(): Vec3Like {
    return {
      x: this.curr.x,
      y: this.curr.y + this.eyeHeight + this.bobAmount,
      z: this.curr.z,
    };
  }

  getLookDirection(): Vec3Like {
    const cosPitch = Math.cos(this.curr.pitch);
    return {
      x: -Math.sin(this.curr.yaw) * cosPitch,
      y: Math.sin(this.curr.pitch),
      z: -Math.cos(this.curr.yaw) * cosPitch,
    };
  }

  get crouching(): boolean {
    return this.isCrouching;
  }

  get staminaPercent(): number {
    return (this.stamina / this.maxStamina) * 100;
  }

  get isExhausted(): boolean {
    return this.exhausted;
  }

  /** Consumes stamina directly (e.g. holding breath inside a hiding locker). */
  drainStamina(amount: number): void {
    this.stamina = Math.max(0, this.stamina - Math.max(0, amount));
    if (this.stamina === 0) {
      this.exhausted = true;
    }
  }

  /** Places the player feet cleanly at a given position (e.g. exiting a Maintenance Locker). */
  setFeetPosition(pos: Vec3Like): void {
    this.curr.x = pos.x;
    this.curr.y = pos.y;
    this.curr.z = pos.z;
    this.prev.x = pos.x;
    this.prev.y = pos.y;
    this.prev.z = pos.z;
  }

  getInterpolatedPose(alpha: number): PlayerPose {
    const interpEye = lerp(this.prevEyeHeight, this.eyeHeight, alpha);
    const interpBob = lerp(this.prevBobAmount, this.bobAmount, alpha);
    return {
      x: lerp(this.prev.x, this.curr.x, alpha),
      y: lerp(this.prev.y, this.curr.y, alpha) + interpEye + interpBob,
      z: lerp(this.prev.z, this.curr.z, alpha),
      yaw: lerp(this.prev.yaw, this.curr.yaw, alpha),
      pitch: lerp(this.prev.pitch, this.curr.pitch, alpha),
    };
  }
}
