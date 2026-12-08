import type { Vec3Like } from '../world/collision';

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
