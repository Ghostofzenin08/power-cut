import { raycastColliders, type AABBCollider, type Vec3Like } from '../world/collision';

export interface SpatialBalance {
  /** Stereo pan from -1 (full left) to +1 (full right) relative to listener yaw. */
  pan: number;
  /** Distance attenuation in [0, 1]. */
  attenuation: number;
  distance: number;
}

/**
 * Computes normalized threat tension in [0, 1] from the nearest active threat distance.
 */
export function computeThreatTension(
  playerPos: Vec3Like,
  threatPositions: readonly Vec3Like[],
  minDist = 1.5,
  maxDist = 14,
): number {
  if (threatPositions.length === 0) return 0;

  let nearest = Infinity;
  for (const pos of threatPositions) {
    const d = Math.hypot(pos.x - playerPos.x, pos.z - playerPos.z);
    if (d < nearest) {
      nearest = d;
    }
  }

  if (nearest >= maxDist) return 0;
  if (nearest <= minDist) return 1;
  const t = 1 - (nearest - minDist) / (maxDist - minDist);
  return Math.max(0, Math.min(1, t * t));
}

/**
 * Computes directional stereo pan [-1..1] and distance attenuation [0..1]
 * relative to the listener's yaw (0 = facing -Z).
 */
export function computeSpatialBalance(
  listenerPos: Vec3Like,
  listenerYaw: number,
  sourcePos: Vec3Like,
  maxDist = 18,
): SpatialBalance {
  const dx = sourcePos.x - listenerPos.x;
  const dz = sourcePos.z - listenerPos.z;
  const distance = Math.hypot(dx, dz);

  if (distance < 1e-4) {
    return { pan: 0, attenuation: 1, distance: 0 };
  }

  const rightX = Math.cos(listenerYaw);
  const rightZ = -Math.sin(listenerYaw);
  const pan = Math.max(-1, Math.min(1, (dx * rightX + dz * rightZ) / distance));
  const attenuation = Math.max(0, Math.min(1, 1 - distance / maxDist));

  return { pan, attenuation, distance };
}

/**
 * Pure deterministic raycast acoustic occlusion in [0, 1]:
 * 0.0 = clear direct line-of-sight, ~0.62 = 1 closed steel door/wall, ~0.88 = 2+ walls.
 */
export function computeAudioOcclusion(
  listenerPos: Vec3Like,
  sourcePos: Vec3Like,
  colliders: readonly AABBCollider[],
): number {
  const start = { x: listenerPos.x, y: Math.max(0.8, listenerPos.y), z: listenerPos.z };
  const end = { x: sourcePos.x, y: Math.max(0.8, sourcePos.y + 0.8), z: sourcePos.z };

  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const dz = end.z - start.z;
  const totalDist = Math.hypot(dx, dy, dz);
  if (totalDist < 0.35) return 0;

  const dir = { x: dx / totalDist, y: dy / totalDist, z: dz / totalDist };
  const blockers = colliders.filter((c) => c.active && c.blocksLight !== false);

  let layers = 0;
  let traveled = 0.1;

  for (let step = 0; step < 3 && traveled < totalDist - 0.2; step++) {
    const origin = {
      x: start.x + dir.x * traveled,
      y: start.y + dir.y * traveled,
      z: start.z + dir.z * traveled,
    };
    const remaining = totalDist - traveled - 0.15;
    if (remaining <= 0.1) break;

    const hit = raycastColliders(origin, dir, remaining, blockers);
    if (!hit.hit) break;

    layers += 1;
    traveled += hit.distance + 0.42;
  }

  if (layers === 0) return 0;
  if (layers === 1) return 0.62;
  return 0.88;
}

/** Maps occlusion factor [0..1] to a realistic Biquad low-pass filter cutoff frequency in Hz. */
export function occlusionToCutoffHz(occlusion: number): number {
  const clamped = Math.max(0, Math.min(1, occlusion));
  // Exponential perceptual curve: 0 -> 18000 Hz, 0.62 -> ~860 Hz, 0.88 -> ~380 Hz
  return Math.round(18000 * Math.pow(0.018, clamped));
}
