import { isEntityLit } from '../ai/freezeDetection';
import { findPath } from '../ai/pathfinding';
import type { PointLightZone } from '../lighting/flareSystem';
import type { FlashlightBeam, LightStateManager } from '../lighting/lightStateManager';
import type { Vec3Like } from '../world/collision';
import type { NavGrid } from '../world/navGrid';

export type LurkerState = 'ambush' | 'hunt' | 'frozen' | 'retreat';

export interface LurkerConfig {
  id?: string;
  height?: number;
  ambushRadius?: number;
  lungeSpeed?: number;
  retreatSpeed?: number;
  catchRadius?: number;
  retreatAfterLitSeconds?: number;
}

export interface LurkerSnapshot {
  id: string;
  state: LurkerState;
  x: number;
  y: number;
  z: number;
  yaw: number;
  isLit: boolean;
  stutterPhase: number;
  caughtPlayer: boolean;
  /** 1.0 when clinging inverted to ceiling pipes in ambush, smoothly drops to 0.0 on lunge! */
  ceilingFraction?: number;
}

export interface LurkerUpdateExtras {
  pointLights?: readonly PointLightZone[];
  noiseTarget?: Vec3Like | null;
  playerHidden?: boolean;
}

/**
 * Lurker: hides in dark corners ('ambush'), lunges at high speed when the player
 * enters its dark proximity or makes loud noise nearby, and is revealed & frozen by light/flares.
 */
export class Lurker {
  readonly id: string;
  readonly height: number;
  readonly ambushRadius: number;
  readonly lungeSpeed: number;
  readonly retreatSpeed: number;
  readonly catchRadius: number;
  readonly retreatAfterLitSeconds: number;

  private readonly cornerPos: Vec3Like;
  private prevPos: Vec3Like;
  private currPos: Vec3Like;
  private yaw = 0;
  private state: LurkerState = 'ambush';
  private isLit = false;
  private litAccumulated = 0;
  private retreatTimer = 0;
  private repathTimer = 0;
  private stutterPhase = 0;
  private ceilingFraction = 1.0;
  private waypoints: Vec3Like[] = [];
  private caughtPlayer = false;

  constructor(spawn: { x: number; z: number; yaw?: number }, config: LurkerConfig = {}) {
    this.id = config.id ?? 'lurker_1';
    this.height = config.height ?? 1.25;
    this.ambushRadius = config.ambushRadius ?? 6.5;
    this.lungeSpeed = config.lungeSpeed ?? 3.5;
    this.retreatSpeed = config.retreatSpeed ?? 4.0;
    this.catchRadius = config.catchRadius ?? 0.8;
    this.retreatAfterLitSeconds = config.retreatAfterLitSeconds ?? 3.0;

    this.cornerPos = { x: spawn.x, y: 0, z: spawn.z };
    this.prevPos = { ...this.cornerPos };
    this.currPos = { ...this.cornerPos };
    this.yaw = spawn.yaw ?? 0;
  }

  reset(spawn?: { x: number; z: number }): void {
    const pos = spawn ? { x: spawn.x, y: 0, z: spawn.z } : { ...this.cornerPos };
    this.prevPos = { ...pos };
    this.currPos = { ...pos };
    this.state = 'ambush';
    this.isLit = false;
    this.litAccumulated = 0;
    this.retreatTimer = 0;
    this.repathTimer = 0;
    this.stutterPhase = 0;
    this.ceilingFraction = 1.0;
    this.waypoints = [];
    this.caughtPlayer = false;
  }

  update(
    dt: number,
    playerPos: Vec3Like,
    navGrid: NavGrid,
    lightState: LightStateManager,
    flashlight?: FlashlightBeam,
    extraBeam?: FlashlightBeam,
    extras?: LurkerUpdateExtras,
  ): void {
    this.prevPos = { ...this.currPos };
    if (this.caughtPlayer) return;

    const lit = isEntityLit(
      this.currPos,
      this.height,
      lightState,
      flashlight,
      extraBeam,
      extras?.pointLights,
    );
    this.isLit = lit.lit;

    if (this.isLit) {
      this.state = 'frozen';
      this.litAccumulated += dt;
      this.stutterPhase += dt * 48;
      if (lit.strobeHit || this.litAccumulated >= this.retreatAfterLitSeconds) {
        this.retreatTimer = lit.strobeHit ? 4.2 : 3.0;
      }
      return;
    }

    // Unlit
    if (this.state === 'frozen') {
      this.state = this.retreatTimer > 0 ? 'retreat' : 'ambush';
    }
    this.litAccumulated = Math.max(0, this.litAccumulated - dt * 0.5);

    const playerHidden = extras?.playerHidden ?? false;
    const noiseTarget = extras?.noiseTarget ?? null;
    const distToPlayer = Math.hypot(playerPos.x - this.currPos.x, playerPos.z - this.currPos.z);

    if (this.state === 'retreat') {
      this.retreatTimer -= dt;
      this.moveAlongPath(dt, this.cornerPos, this.retreatSpeed, navGrid, lightState);
      if (this.retreatTimer <= 0) {
        this.state = 'ambush';
        this.litAccumulated = 0;
      }
      return;
    }

    if (this.state === 'ambush') {
      // Clings inverted to dark overhead conduits until player enters ambush zone
      this.ceilingFraction = Math.min(1, this.ceilingFraction + dt * 2.5);
      if ((!playerHidden && distToPlayer <= this.ambushRadius) || noiseTarget) {
        this.state = 'hunt';
        this.repathTimer = 0;
      }
      return;
    }

    // Drop rapidly from ceiling pipes onto floor when springing ambush!
    this.ceilingFraction = Math.max(0, this.ceilingFraction - dt * 5.2);

    // Hunt lunge
    if (playerHidden) {
      this.moveAlongPath(dt, this.cornerPos, this.retreatSpeed * 0.75, navGrid, lightState);
      return;
    }

    if (distToPlayer <= this.catchRadius) {
      this.caughtPlayer = true;
      return;
    }
    const target = noiseTarget && distToPlayer > this.ambushRadius ? noiseTarget : playerPos;
    this.moveAlongPath(dt, target, this.lungeSpeed, navGrid, lightState);
    if (
      Math.hypot(playerPos.x - this.currPos.x, playerPos.z - this.currPos.z) <= this.catchRadius
    ) {
      this.caughtPlayer = true;
    }
  }

  private moveAlongPath(
    dt: number,
    target: Vec3Like,
    speed: number,
    navGrid: NavGrid,
    lightState: LightStateManager,
  ): void {
    this.repathTimer -= dt;
    if (this.repathTimer <= 0 || this.waypoints.length === 0) {
      this.repathTimer = 0.3;
      this.waypoints = findPath(navGrid, this.currPos, target, { lightState, litCellPenalty: 14 });
    }
    const wp = this.waypoints[0];
    if (!wp) return;

    const dx = wp.x - this.currPos.x;
    const dz = wp.z - this.currPos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.12) {
      this.waypoints.shift();
      return;
    }
    const step = Math.min(dist, speed * dt);
    this.currPos.x += (dx / dist) * step;
    this.currPos.z += (dz / dist) * step;
    this.yaw = Math.atan2(-(dx / dist), -(dz / dist));
  }

  getSnapshot(alpha = 1): LurkerSnapshot {
    return {
      id: this.id,
      state: this.state,
      x: this.prevPos.x + (this.currPos.x - this.prevPos.x) * alpha,
      y: this.prevPos.y + (this.currPos.y - this.prevPos.y) * alpha,
      z: this.prevPos.z + (this.currPos.z - this.prevPos.z) * alpha,
      yaw: this.yaw,
      isLit: this.isLit,
      stutterPhase: this.stutterPhase,
      caughtPlayer: this.caughtPlayer,
      ceilingFraction: this.ceilingFraction,
    };
  }
}
