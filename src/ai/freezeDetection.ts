import type { PointLightZone } from '../lighting/flareSystem';
import type {
  FlashlightBeam,
  LightQueryResult,
  LightStateManager,
} from '../lighting/lightStateManager';
import { raycastColliders, type AABBCollider, type Vec3Like } from '../world/collision';

/**
 * Multi-point light detection for entities.
 * Checks lower torso, chest, and head so doorway peeks, partial beams, or flares reliably trigger freeze.
 */
export function isEntityLit(
  position: Vec3Like,
  height: number,
  lightState: LightStateManager,
  flashlight?: FlashlightBeam,
  extraBeam?: FlashlightBeam,
  pointLights?: readonly PointLightZone[],
): LightQueryResult {
  const sampleHeights = [height * 0.25, height * 0.55, height * 0.88];
  let bestResult: LightQueryResult = { lit: false, source: 'none', intensity: 0, strobeHit: false };

  for (const offsetY of sampleHeights) {
    const result = lightState.queryPoint(
      { x: position.x, y: position.y + offsetY, z: position.z },
      flashlight,
      extraBeam,
      pointLights,
    );
    if (result.lit && result.intensity >= bestResult.intensity) {
      bestResult = {
        ...result,
        strobeHit: Boolean(bestResult.strobeHit || result.strobeHit),
      };
    } else if (result.strobeHit) {
      bestResult.strobeHit = true;
    }
  }

  return bestResult;
}

/**
 * Checks whether an entity is inside the player's camera FOV cone with clear line-of-sight.
 * Used by the Mimic (freezes when observed OR lit).
 */
export function isEntityObserved(
  entityPos: Vec3Like,
  entityHeight: number,
  playerEyePos: Vec3Like,
  playerLookDir: Vec3Like,
  colliders: readonly AABBCollider[],
  cosHalfFov = Math.cos((42 * Math.PI) / 180),
  maxRange = 22,
): boolean {
  const targetY = entityPos.y + entityHeight * 0.55;
  const dx = entityPos.x - playerEyePos.x;
  const dy = targetY - playerEyePos.y;
  const dz = entityPos.z - playerEyePos.z;
  const dist = Math.hypot(dx, dy, dz);

  if (dist > maxRange) return false;
  if (dist < 0.25) return true;

  const dirX = dx / dist;
  const dirY = dy / dist;
  const dirZ = dz / dist;
  const dot = dirX * playerLookDir.x + dirY * playerLookDir.y + dirZ * playerLookDir.z;
  if (dot < cosHalfFov) return false;

  const blockers = colliders.filter((c) => c.active && c.blocksLight !== false);
  const hit = raycastColliders(playerEyePos, { x: dirX, y: dirY, z: dirZ }, dist - 0.15, blockers);
  return !hit.hit;
}
