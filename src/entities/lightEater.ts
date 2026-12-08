import { isEntityLit } from '../ai/freezeDetection';
import { findPath } from '../ai/pathfinding';
import type { FlashlightBeam, LightStateManager } from '../lighting/lightStateManager';
import type { PowerGrid } from '../power/powerGrid';
import type { Vec3Like } from '../world/collision';
import type { NavGrid } from '../world/navGrid';

export type LightEaterState = 'roam' | 'seek_light' | 'draining' | 'lured';

export interface LightEaterConfig {
  id?: string;
  height?: number;
  moveSpeed?: number;
  lureSpeed?: number;
  drainRadius?: number;
  fuelDrainPerSecond?: number;
}

export interface LightEaterSnapshot {
  id: string;
  state: LightEaterState;
  x: number;
  y: number;
  z: number;
  yaw: number;
  isDraining: boolean;
  targetRoomId: string | null;
}

/**
 * Light-eater: feeds on active room lights, draining PowerGrid fuel rapidly.
 * Counterplay: lure it away with the flashlight beam ('lured') or block it with closed doors.
 */
export class LightEater {
  readonly id: string;
  readonly height: number;
  readonly moveSpeed: number;
  readonly lureSpeed: number;
  readonly drainRadius: number;
  readonly fuelDrainPerSecond: number;

  private readonly homePos: Vec3Like;
  private prevPos: Vec3Like;
  private currPos: Vec3Like;
  private yaw = 0;
  private state: LightEaterState = 'roam';
  private targetRoomId: string | null = null;
  private isDraining = false;
  private repathTimer = 0;
  private waypoints: Vec3Like[] = [];

  constructor(spawn: { x: number; z: number; yaw?: number }, config: LightEaterConfig = {}) {
    this.id = config.id ?? 'light_eater_1';
    this.height = config.height ?? 1.4;
    this.moveSpeed = config.moveSpeed ?? 2.2;
    this.lureSpeed = config.lureSpeed ?? 3.1;
    this.drainRadius = config.drainRadius ?? 2.6;
    this.fuelDrainPerSecond = config.fuelDrainPerSecond ?? 2.4;

    this.homePos = { x: spawn.x, y: 0, z: spawn.z };
    this.prevPos = { ...this.homePos };
    this.currPos = { ...this.homePos };
    this.yaw = spawn.yaw ?? 0;
  }

  reset(spawn?: { x: number; z: number }): void {
    const pos = spawn ? { x: spawn.x, y: 0, z: spawn.z } : { ...this.homePos };
    this.prevPos = { ...pos };
    this.currPos = { ...pos };
    this.state = 'roam';
    this.targetRoomId = null;
    this.isDraining = false;
    this.repathTimer = 0;
    this.waypoints = [];
  }

  update(
    dt: number,
    navGrid: NavGrid,
    lightState: LightStateManager,
    powerGrid: PowerGrid,
    flashlight?: FlashlightBeam,
  ): void {
    this.prevPos = { ...this.currPos };
    this.isDraining = false;

    // 1. Flashlight lure takes priority: chases the player's flashlight origin
    const litCheck = isEntityLit(this.currPos, this.height, lightState, flashlight);
    if (
      flashlight &&
      flashlight.active &&
      flashlight.intensity >= 0.25 &&
      (litCheck.source === 'flashlight' || litCheck.source === 'both')
    ) {
      this.state = 'lured';
      this.targetRoomId = null;
      this.moveAlongPath(dt, flashlight.origin, this.lureSpeed, navGrid);
      return;
    }

    // 2. Otherwise seek nearest reachable active room light
    const activeLights = lightState.getRoomLights().filter((l) => l.enabled);
    if (activeLights.length === 0) {
      this.state = 'roam';
      this.targetRoomId = null;
      return;
    }

    let bestLight = activeLights[0];
    let bestDist = Infinity;
    for (const light of activeLights) {
      const d = Math.hypot(light.position.x - this.currPos.x, light.position.z - this.currPos.z);
      if (d < bestDist) {
        bestDist = d;
        bestLight = light;
      }
    }

    if (!bestLight) {
      this.state = 'roam';
      return;
    }

    this.targetRoomId = bestLight.roomId;

    if (bestDist <= this.drainRadius) {
      this.state = 'draining';
      this.isDraining = true;
      // Drain extra fuel from PowerGrid by applying an extra fuel-burn step (clamped >= 0)
      const currentSnap = powerGrid.getSnapshot();
      if (!currentSnap.isBlackout) {
        const drain = this.fuelDrainPerSecond * dt;
        // Use negative refuel? refuel clamps >= 0, so we track via powerGrid.update or dedicated drain
        // Let's drain via a small helper or direct proportional update:
        // Actually, PowerGrid.fuel is private; let's add drainFuel(amount) to PowerGrid!
        powerGrid.drainFuel(drain);
      }
      return;
    }

    this.state = 'seek_light';
    this.moveAlongPath(dt, bestLight.position, this.moveSpeed, navGrid);
  }

  private moveAlongPath(dt: number, target: Vec3Like, speed: number, navGrid: NavGrid): void {
    this.repathTimer -= dt;
    if (this.repathTimer <= 0 || this.waypoints.length === 0) {
      this.repathTimer = 0.4;
      this.waypoints = findPath(navGrid, this.currPos, target);
    }

    const wp = this.waypoints[0];
    if (!wp) return;

    const dx = wp.x - this.currPos.x;
    const dz = wp.z - this.currPos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.15) {
      this.waypoints.shift();
      return;
    }
    const step = Math.min(dist, speed * dt);
    this.currPos.x += (dx / dist) * step;
    this.currPos.z += (dz / dist) * step;
    this.yaw = Math.atan2(-(dx / dist), -(dz / dist));
  }

  getSnapshot(alpha = 1): LightEaterSnapshot {
    return {
      id: this.id,
      state: this.state,
      x: this.prevPos.x + (this.currPos.x - this.prevPos.x) * alpha,
      y: this.prevPos.y + (this.currPos.y - this.prevPos.y) * alpha,
      z: this.prevPos.z + (this.currPos.z - this.prevPos.z) * alpha,
      yaw: this.yaw,
      isDraining: this.isDraining,
      targetRoomId: this.targetRoomId,
    };
  }
}
