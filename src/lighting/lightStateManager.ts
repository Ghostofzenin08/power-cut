import { raycastColliders, type AABBCollider, type Vec3Like } from '../world/collision';
import type { PointLightZone } from './flareSystem';

export interface RoomLightSource {
  id: string;
  roomId: string;
  position: Vec3Like;
  range: number;
  enabled: boolean;
  /** Optional bounding box of the room so ceiling lights don't bleed through thin walls */
  bounds: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  };
}

export interface FlashlightBeam {
  active: boolean;
  origin: Vec3Like;
  direction: Vec3Like;
  range: number;
  cosHalfAngle: number;
  intensity: number;
  /** True during an Overclocked Strobe Burst to trigger immediate entity retreat. */
  strobeBurst?: boolean;
}

export interface LightQueryResult {
  lit: boolean;
  source: 'room' | 'flashlight' | 'both' | 'none';
  intensity: number;
  strobeHit?: boolean;
}

/**
 * Deterministic light-state manager used by AI and the Phase 2 debug visualizer.
 * Evaluates room lights, player flashlight / CCTV IR beams, and active Emergency Flares with AABB occlusion.
 */
export class LightStateManager {
  private readonly roomLights: RoomLightSource[] = [];
  private lightBlockingColliders: AABBCollider[] = [];

  setRoomLights(lights: RoomLightSource[]): void {
    this.roomLights.length = 0;
    this.roomLights.push(...lights);
  }

  getRoomLights(): readonly RoomLightSource[] {
    return this.roomLights;
  }

  setRoomLightEnabled(roomId: string, enabled: boolean): boolean {
    const light = this.roomLights.find((l) => l.roomId === roomId);
    if (!light) return false;
    light.enabled = enabled;
    return true;
  }

  toggleRoomLight(roomId: string): boolean | null {
    const light = this.roomLights.find((l) => l.roomId === roomId);
    if (!light) return null;
    light.enabled = !light.enabled;
    return light.enabled;
  }

  /** Caches colliders that block light (walls, closed doors, large props). */
  updateOccluders(colliders: readonly AABBCollider[]): void {
    this.lightBlockingColliders = colliders.filter((c) => c.active && c.blocksLight !== false);
  }

  /**
   * Determines whether a world-space point is lit by any active room light, flashlight,
   * extra beam (e.g. CCTV IR), or burning Emergency Chemical Flare.
   */
  queryPoint(
    point: Vec3Like,
    flashlight?: FlashlightBeam,
    extraBeam?: FlashlightBeam,
    pointLights?: readonly PointLightZone[],
  ): LightQueryResult {
    let litByRoom = false;
    let roomIntensity = 0;

    for (const light of this.roomLights) {
      if (!light.enabled) continue;
      if (
        point.x < light.bounds.minX ||
        point.x > light.bounds.maxX ||
        point.z < light.bounds.minZ ||
        point.z > light.bounds.maxZ
      ) {
        continue;
      }

      const dx = point.x - light.position.x;
      const dy = point.y - light.position.y;
      const dz = point.z - light.position.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > light.range) continue;

      if (dist > 0.05) {
        const dir = { x: dx / dist, y: dy / dist, z: dz / dist };
        const hit = raycastColliders(light.position, dir, dist - 0.05, this.lightBlockingColliders);
        if (hit.hit) continue;
      }

      litByRoom = true;
      const atten = Math.max(0.1, 1 - dist / light.range);
      roomIntensity = Math.max(roomIntensity, atten);
    }

    // Active Emergency Chemical Flares create temporary radial safe-light freeze zones
    if (pointLights && pointLights.length > 0) {
      for (const fl of pointLights) {
        if (fl.intensity < 0.2) continue;
        const dx = point.x - fl.position.x;
        const dy = point.y - fl.position.y;
        const dz = point.z - fl.position.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist > fl.radius) continue;

        if (dist > 0.1) {
          const dir = { x: dx / dist, y: dy / dist, z: dz / dist };
          const hit = raycastColliders(fl.position, dir, dist - 0.08, this.lightBlockingColliders);
          if (hit.hit) continue;
        }
        litByRoom = true;
        const atten = Math.max(0.15, (1 - dist / fl.radius) * fl.intensity);
        roomIntensity = Math.max(roomIntensity, atten);
      }
    }

    let litByFlashlight = false;
    let flashIntensity = 0;
    let strobeHit = false;

    for (const beam of [flashlight, extraBeam]) {
      if (!beam || !beam.active || beam.intensity < 0.25) continue;
      const dx = point.x - beam.origin.x;
      const dy = point.y - beam.origin.y;
      const dz = point.z - beam.origin.z;
      const dist = Math.hypot(dx, dy, dz);

      if (dist <= beam.range) {
        if (dist < 0.2) {
          litByFlashlight = true;
          flashIntensity = Math.max(flashIntensity, beam.intensity);
          if (beam.strobeBurst) strobeHit = true;
        } else {
          const dirX = dx / dist;
          const dirY = dy / dist;
          const dirZ = dz / dist;
          const dot = dirX * beam.direction.x + dirY * beam.direction.y + dirZ * beam.direction.z;

          if (dot >= beam.cosHalfAngle) {
            const hit = raycastColliders(
              beam.origin,
              { x: dirX, y: dirY, z: dirZ },
              dist - 0.05,
              this.lightBlockingColliders,
            );
            if (!hit.hit) {
              litByFlashlight = true;
              const distFalloff = Math.max(0.1, 1 - dist / beam.range);
              flashIntensity = Math.max(flashIntensity, beam.intensity * distFalloff);
              if (beam.strobeBurst) strobeHit = true;
            }
          }
        }
      }
    }

    const source =
      litByRoom && litByFlashlight
        ? 'both'
        : litByRoom
          ? 'room'
          : litByFlashlight
            ? 'flashlight'
            : 'none';

    return {
      lit: litByRoom || litByFlashlight,
      source,
      intensity: Math.max(roomIntensity, flashIntensity),
      strobeHit,
    };
  }
}
