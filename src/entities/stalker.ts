import { isEntityLit } from '../ai/freezeDetection';
import { findPath } from '../ai/pathfinding';
import type { PointLightZone } from '../lighting/flareSystem';
import type { FlashlightBeam, LightStateManager } from '../lighting/lightStateManager';
import type { Vec3Like } from '../world/collision';
import type { DoorDef } from '../world/levelData';
import type { NavGrid } from '../world/navGrid';

export type EntityAIState = 'idle' | 'hunt' | 'frozen' | 'retreat';

export interface StalkerConfig {
  id?: string;
  height?: number;
  huntSpeed?: number;
  retreatSpeed?: number;
  aggroRadius?: number;
  catchRadius?: number;
  retreatAfterLitSeconds?: number;
  retreatDuration?: number;
}

export interface StalkerSnapshot {
  id: string;
  state: EntityAIState;
  x: number;
  y: number;
  z: number;
  yaw: number;
  isLit: boolean;
  frozenStutterPhase: number;
  /** Deterministic contorted statue pose [0..5] locked whenever light hits the Stalker. */
  frozenPoseIndex: number;
  /** True during the brief high-speed darkness lunge right after a light flickers off. */
  flickerBurstActive: boolean;
  caughtPlayer: boolean;
  /** Non-null on the exact tick the Stalker violently pounds a closed steel door. */
  justPoundedDoorId?: string | null;
}

export interface StalkerUpdateExtras {
  pointLights?: readonly PointLightZone[];
  noiseTarget?: Vec3Like | null;
  playerHidden?: boolean;
  doors?: readonly DoorDef[];
  speedMultiplier?: number;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

/**
 * Pure simulation for the Stalker entity:
 * - Freezes immediately when lit by room light, flashlight, CCTV IR, or Emergency Flare
 * - Retreats immediately if struck by an Overclocked Strobe Burst or held in light (~5.5s)
 * - Hunts the player through darkness and investigates loud sprint/door/machinery noises
 * - Violently pounds closed bulkhead doors blocking its pursuit, shaking them & spiking door draw
 */
export class Stalker {
  readonly id: string;
  readonly height: number;
  readonly huntSpeed: number;
  readonly retreatSpeed: number;
  readonly aggroRadius: number;
  readonly catchRadius: number;
  readonly retreatAfterLitSeconds: number;
  readonly retreatDuration: number;

  private readonly homePos: Vec3Like;
  private prevPos: Vec3Like;
  private currPos: Vec3Like;
  private prevYaw = 0;
  private currYaw = 0;

  private state: EntityAIState = 'idle';
  private preFreezeState: 'hunt' | 'retreat' = 'hunt';
  private isLit = false;
  private litAccumulated = 0;
  private retreatTimer = 0;
  private repathTimer = 0;
  private frozenStutterPhase = 0;
  private frozenPoseIndex = 0;
  private flickerBurstTimer = 0;
  private poundCooldown = 0;
  private justPoundedDoorId: string | null = null;
  private waypoints: Vec3Like[] = [];
  private caughtPlayer = false;

  constructor(
    spawn: { x: number; y?: number; z: number; yaw?: number },
    config: StalkerConfig = {},
  ) {
    this.id = config.id ?? 'stalker_1';
    this.height = config.height ?? 1.95;
    this.huntSpeed = config.huntSpeed ?? 2.65;
    this.retreatSpeed = config.retreatSpeed ?? 3.8;
    this.aggroRadius = config.aggroRadius ?? 22;
    this.catchRadius = config.catchRadius ?? 0.85;
    this.retreatAfterLitSeconds = config.retreatAfterLitSeconds ?? 5.5;
    this.retreatDuration = config.retreatDuration ?? 3.5;

    this.homePos = { x: spawn.x, y: spawn.y ?? 0, z: spawn.z };
    this.prevPos = { ...this.homePos };
    this.currPos = { ...this.homePos };
    this.prevYaw = spawn.yaw ?? 0;
    this.currYaw = spawn.yaw ?? 0;
  }

  reset(spawn?: { x: number; z: number }): void {
    const pos = spawn ? { x: spawn.x, y: 0, z: spawn.z } : { ...this.homePos };
    this.prevPos = { ...pos };
    this.currPos = { ...pos };
    this.state = 'idle';
    this.preFreezeState = 'hunt';
    this.isLit = false;
    this.litAccumulated = 0;
    this.retreatTimer = 0;
    this.repathTimer = 0;
    this.frozenStutterPhase = 0;
    this.frozenPoseIndex = 0;
    this.flickerBurstTimer = 0;
    this.poundCooldown = 0;
    this.justPoundedDoorId = null;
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
    extras?: StalkerUpdateExtras,
  ): void {
    this.prevPos = { ...this.currPos };
    this.prevYaw = this.currYaw;
    this.justPoundedDoorId = null;
    if (this.poundCooldown > 0) {
      this.poundCooldown = Math.max(0, this.poundCooldown - dt);
    }

    if (this.caughtPlayer) return;

    const lightResult = isEntityLit(
      this.currPos,
      this.height,
      lightState,
      flashlight,
      extraBeam,
      extras?.pointLights,
    );
    this.isLit = lightResult.lit;

    if (this.isLit) {
      if (this.state !== 'frozen') {
        this.preFreezeState = this.state === 'retreat' ? 'retreat' : 'hunt';
        this.state = 'frozen';
        this.frozenPoseIndex = (this.frozenPoseIndex + 1) % 6;
      }
      this.flickerBurstTimer = 0;
      this.litAccumulated += dt;
      this.frozenStutterPhase += dt * 42;

      if (lightResult.strobeHit || this.litAccumulated >= this.retreatAfterLitSeconds) {
        this.preFreezeState = 'retreat';
        this.retreatTimer = lightResult.strobeHit
          ? this.retreatDuration * 1.35
          : this.retreatDuration;
      }
      return;
    }

    this.litAccumulated = Math.max(0, this.litAccumulated - dt * 0.5);
    if (this.state === 'frozen') {
      this.state = this.preFreezeState;
      this.repathTimer = 0;
      // Darkness snap-lunge: when lights flicker off mid-hunt, Stalker darts forward rapidly
      if (this.state === 'hunt') {
        this.flickerBurstTimer = 0.26;
      }
    }
    if (this.flickerBurstTimer > 0) {
      this.flickerBurstTimer = Math.max(0, this.flickerBurstTimer - dt);
    }

    const playerHidden = extras?.playerHidden ?? false;
    const noiseTarget = extras?.noiseTarget ?? null;
    const speedMult = extras?.speedMultiplier ?? 1.0;
    const distToPlayer = Math.hypot(playerPos.x - this.currPos.x, playerPos.z - this.currPos.z);

    if (this.state === 'idle') {
      if (noiseTarget || (!playerHidden && distToPlayer <= this.aggroRadius)) {
        this.state = 'hunt';
        this.repathTimer = 0;
      }
      return;
    }

    if (this.state === 'retreat') {
      this.retreatTimer -= dt;
      this.moveAlongPath(dt, this.homePos, this.retreatSpeed, navGrid, lightState);
      if (this.retreatTimer <= 0) {
        this.state = 'hunt';
        this.litAccumulated = 0;
        this.repathTimer = 0;
      }
      return;
    }

    if (playerHidden) {
      const patrolTarget = noiseTarget ?? this.homePos;
      this.moveAlongPath(dt, patrolTarget, this.huntSpeed * 0.78, navGrid, lightState);
      return;
    }

    if (distToPlayer <= this.catchRadius) {
      this.caughtPlayer = true;
      return;
    }

    const huntTarget = noiseTarget && distToPlayer > 7.5 ? noiseTarget : playerPos;
    const burstMult = this.flickerBurstTimer > 0 ? 2.25 : 1.0;
    const moved = this.moveAlongPath(
      dt,
      huntTarget,
      this.huntSpeed * speedMult * burstMult,
      navGrid,
      lightState,
    );

    // Door-Pounding Behavior: if blocked by a closed steel bulkhead door while player is near, pound it!
    if (!moved && extras?.doors && distToPlayer < 10.5) {
      let nearestClosedDoor: DoorDef | null = null;
      let bestDist = 2.15;
      for (const door of extras.doors) {
        if (door.isOpen) continue;
        const d = Math.hypot(door.x - this.currPos.x, door.z - this.currPos.z);
        if (d < bestDist) {
          bestDist = d;
          nearestClosedDoor = door;
        }
      }
      if (nearestClosedDoor) {
        const dx = nearestClosedDoor.x - this.currPos.x;
        const dz = nearestClosedDoor.z - this.currPos.z;
        const targetYaw = Math.atan2(-dx, -dz);
        this.currYaw = lerpAngle(this.currYaw, targetYaw, Math.min(1, dt * 10));

        if (this.poundCooldown <= 0) {
          this.justPoundedDoorId = nearestClosedDoor.id;
          this.poundCooldown = 1.15;
        }
      }
    }

    const postDist = Math.hypot(playerPos.x - this.currPos.x, playerPos.z - this.currPos.z);
    if (postDist <= this.catchRadius) {
      this.caughtPlayer = true;
    }
  }

  private moveAlongPath(
    dt: number,
    target: Vec3Like,
    speed: number,
    navGrid: NavGrid,
    lightState: LightStateManager,
  ): boolean {
    this.repathTimer -= dt;
    if (this.repathTimer <= 0 || this.waypoints.length === 0) {
      this.repathTimer = 0.35;
      this.waypoints = findPath(navGrid, this.currPos, target, { lightState, litCellPenalty: 12 });
    }

    const nextWp = this.waypoints[0];
    if (!nextWp) return false;

    const dx = nextWp.x - this.currPos.x;
    const dz = nextWp.z - this.currPos.z;
    const dist = Math.hypot(dx, dz);

    if (dist < 0.12) {
      this.waypoints.shift();
      return true;
    }

    const step = Math.min(dist, speed * dt);
    const dirX = dx / dist;
    const dirZ = dz / dist;
    this.currPos.x += dirX * step;
    this.currPos.z += dirZ * step;

    const targetYaw = Math.atan2(-dirX, -dirZ);
    this.currYaw = lerpAngle(this.currYaw, targetYaw, Math.min(1, dt * 10));
    return true;
  }

  getSnapshot(alpha = 1): StalkerSnapshot {
    return {
      id: this.id,
      state: this.state,
      x: this.prevPos.x + (this.currPos.x - this.prevPos.x) * alpha,
      y: this.prevPos.y + (this.currPos.y - this.prevPos.y) * alpha,
      z: this.prevPos.z + (this.currPos.z - this.prevPos.z) * alpha,
      yaw: lerpAngle(this.prevYaw, this.currYaw, alpha),
      isLit: this.isLit,
      frozenStutterPhase: this.frozenStutterPhase,
      frozenPoseIndex: this.frozenPoseIndex,
      flickerBurstActive: this.flickerBurstTimer > 0,
      caughtPlayer: this.caughtPlayer,
      justPoundedDoorId: this.justPoundedDoorId,
    };
  }
}
