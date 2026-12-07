export interface AABBCollider {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  /** Whether this collider is currently solid (e.g., false for an open door). */
  active: boolean;
  /** Whether this collider blocks light/line-of-sight (used in Phase 2/4). */
  blocksLight?: boolean;
}

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface RaycastHit {
  hit: boolean;
  distance: number;
  colliderId: string | null;
}

/**
 * Resolves horizontal (XZ) circle-vs-AABB collisions with smooth wall sliding.
 * Performs multiple relaxation passes to handle corners cleanly.
 */
export function resolveHorizontalCollision(
  x: number,
  z: number,
  radius: number,
  playerMinY: number,
  playerMaxY: number,
  colliders: readonly AABBCollider[],
  iterations = 3,
): { x: number; z: number } {
  let px = x;
  let pz = z;

  for (let iter = 0; iter < iterations; iter++) {
    for (const box of colliders) {
      if (!box.active) continue;
      // Check vertical overlap (with small epsilon to ignore floor contact)
      if (playerMaxY <= box.minY + 0.001 || playerMinY >= box.maxY - 0.001) {
        continue;
      }

      const closestX = Math.max(box.minX, Math.min(px, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(pz, box.maxZ));

      const dx = px - closestX;
      const dz = pz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          px += (dx / dist) * overlap;
          pz += (dz / dist) * overlap;
        } else {
          // Center is inside the box; push out along shallowest axis
          const penLeft = px - box.minX;
          const penRight = box.maxX - px;
          const penTop = pz - box.minZ;
          const penBottom = box.maxZ - pz;
          const minPen = Math.min(penLeft, penRight, penTop, penBottom);

          if (minPen === penLeft) px = box.minX - radius;
          else if (minPen === penRight) px = box.maxX + radius;
          else if (minPen === penTop) pz = box.minZ - radius;
          else pz = box.maxZ + radius;
        }
      }
    }
  }

  return { x: px, z: pz };
}

/**
 * Checks whether a cylinder of given radius and standingHeight can stand at (x, z)
 * without intersecting any overhead/surrounding colliders.
 */
export function canOccupyHeight(
  x: number,
  z: number,
  radius: number,
  minY: number,
  height: number,
  colliders: readonly AABBCollider[],
): boolean {
  const maxY = minY + height;
  for (const box of colliders) {
    if (!box.active) continue;
    if (maxY <= box.minY + 0.001 || minY >= box.maxY - 0.001) {
      continue;
    }
    const closestX = Math.max(box.minX, Math.min(x, box.maxX));
    const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
    const dx = x - closestX;
    const dz = z - closestZ;
    if (dx * dx + dz * dz < radius * radius - 1e-5) {
      return false;
    }
  }
  return true;
}

/**
 * Slab-method raycast against active AABB colliders.
 */
export function raycastColliders(
  origin: Vec3Like,
  dir: Vec3Like,
  maxDistance: number,
  colliders: readonly AABBCollider[],
): RaycastHit {
  let closestDist = maxDistance;
  let hitId: string | null = null;

  const invX = dir.x !== 0 ? 1 / dir.x : Infinity;
  const invY = dir.y !== 0 ? 1 / dir.y : Infinity;
  const invZ = dir.z !== 0 ? 1 / dir.z : Infinity;

  for (const box of colliders) {
    if (!box.active) continue;

    const t1 = (box.minX - origin.x) * invX;
    const t2 = (box.maxX - origin.x) * invX;
    const t3 = (box.minY - origin.y) * invY;
    const t4 = (box.maxY - origin.y) * invY;
    const t5 = (box.minZ - origin.z) * invZ;
    const t6 = (box.maxZ - origin.z) * invZ;

    const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4), Math.min(t5, t6));
    const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4), Math.max(t5, t6));

    if (tmax < 0 || tmin > tmax || tmin > closestDist) {
      continue;
    }

    const hitDist = tmin >= 0 ? tmin : tmax;
    if (hitDist >= 0 && hitDist < closestDist) {
      closestDist = hitDist;
      hitId = box.id;
    }
  }

  return {
    hit: hitId !== null,
    distance: closestDist,
    colliderId: hitId,
  };
}
