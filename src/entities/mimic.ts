import { isEntityLit, isEntityObserved } from '../ai/freezeDetection';
import { findPath } from '../ai/pathfinding';
import type { PointLightZone } from '../lighting/flareSystem';
import type { FlashlightBeam, LightStateManager } from '../lighting/lightStateManager';
import type { AABBCollider, Vec3Like } from '../world/collision';
import type { NavGrid } from '../world/navGrid';

export type MimicState = 'disguised' | 'stalk' | 'frozen';

export interface MimicConfig {
  id?: string;
  height?: number;
  stalkSpeed?: number;
  activationRadius?: number;
  catchRadius?: number;
}

export interface MimicSnapshot {
  id: string;
  state: MimicState;
  x: number;
  y: number;
  z: number;
  yaw: number;
  isObserved: boolean;
  isLit: boolean;
  caughtPlayer: boolean;
}

/**
 * Mimic: disguised as a facility crate.
 * Moves ONLY when neither observed in the player's FOV nor lit by any light source.
 */
export class Mimic {
  readonly id: string;
  readonly height: number;
  readonly stalkSpeed: number;
  readonly activationRadius: number;
  readonly catchRadius: number;

  private readonly homePos: Vec3Like;
  private prevPos: Vec3Like;
  private currPos: Vec3Like;
  private yaw = 0;
  private state: MimicState = 'disguised';
  private isObserved = false;
  private isLit = false;
  private repathTimer = 0;
  private waypoints: Vec3Like[] = [];
  private caughtPlayer = false;

  constructor(spawn: { x: number; z: number; yaw?: number }, config: MimicConfig = {}) {
    this.id = config.id ?? 'mimic_1';
    this.height = config.height ?? 1.15;
    this.stalkSpeed = config.stalkSpeed ?? 2.35;
    this.activationRadius = config.activationRadius ?? 14;
    this.catchRadius = config.catchRadius ?? 0.85;

    this.homePos = { x: spawn.x, y: 0, z: spawn.z };
    this.prevPos = { ...this.homePos };
    this.currPos = { ...this.homePos };
    this.yaw = spawn.yaw ?? 0;
  }

  reset(spawn?: { x: number; z: number }): void {
    const pos = spawn ? { x: spawn.x, y: 0, z: spawn.z } : { ...this.homePos };
    this.prevPos = { ...pos };
    this.currPos = { ...pos };
    this.state = 'disguised';
    this.isObserved = false;
    this.isLit = false;
    this.repathTimer = 0;
    this.waypoints = [];
    this.caughtPlayer = false;
  }

  update(
    dt: number,
    playerFeetPos: Vec3Like,
    playerEyePos: Vec3Like,
    playerLookDir: Vec3Like,
    colliders: readonly AABBCollider[],
    navGrid: NavGrid,
    lightState: LightStateManager,
    flashlight?: FlashlightBeam,
    extraBeam?: FlashlightBeam,
    pointLights?: readonly PointLightZone[],
    playerHidden = false,
  ): void {
    this.prevPos = { ...this.currPos };
    if (this.caughtPlayer) return;

    const lit = isEntityLit(
      this.currPos,
      this.height,
      lightState,
      flashlight,
      extraBeam,
      pointLights,
    );
    this.isLit = lit.lit;
    this.isObserved = isEntityObserved(
      this.currPos,
      this.height,
      playerEyePos,
      playerLookDir,
      colliders,
    );

    // Freezes into disguised prop pose whenever lit OR observed
    if (this.isLit || this.isObserved || playerHidden) {
      this.state = 'frozen';
      return;
    }

    const dist = Math.hypot(playerFeetPos.x - this.currPos.x, playerFeetPos.z - this.currPos.z);
    if (dist > this.activationRadius) {
      this.state = 'disguised';
      return;
    }

    this.state = 'stalk';
    if (dist <= this.catchRadius) {
      this.caughtPlayer = true;
      return;
    }

    this.repathTimer -= dt;
    if (this.repathTimer <= 0 || this.waypoints.length === 0) {
      this.repathTimer = 0.4;
      this.waypoints = findPath(navGrid, this.currPos, playerFeetPos, {
        lightState,
        litCellPenalty: 10,
      });
    }

    const wp = this.waypoints[0];
    if (!wp) return;

    const dx = wp.x - this.currPos.x;
    const dz = wp.z - this.currPos.z;
    const wpDist = Math.hypot(dx, dz);
    if (wpDist < 0.12) {
      this.waypoints.shift();
      return;
    }

    const step = Math.min(wpDist, this.stalkSpeed * dt);
    this.currPos.x += (dx / wpDist) * step;
    this.currPos.z += (dz / wpDist) * step;
    this.yaw = Math.atan2(-(dx / wpDist), -(dz / wpDist));

    if (
      Math.hypot(playerFeetPos.x - this.currPos.x, playerFeetPos.z - this.currPos.z) <=
      this.catchRadius
    ) {
      this.caughtPlayer = true;
    }
  }

  getSnapshot(alpha = 1): MimicSnapshot {
    return {
      id: this.id,
      state: this.state,
      x: this.prevPos.x + (this.currPos.x - this.prevPos.x) * alpha,
      y: this.prevPos.y + (this.currPos.y - this.prevPos.y) * alpha,
      z: this.prevPos.z + (this.currPos.z - this.prevPos.z) * alpha,
      yaw: this.yaw,
      isObserved: this.isObserved,
      isLit: this.isLit,
      caughtPlayer: this.caughtPlayer,
    };
  }
}
