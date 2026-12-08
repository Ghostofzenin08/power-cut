import type {
  FlashlightBeam,
  LightQueryResult,
  LightStateManager,
} from '../lighting/lightStateManager';
import type { Vec3Like } from '../world/collision';

/**
 * Multi-point light detection for entities.
 * Checks lower torso, chest, and head so doorway peeks or partial beams reliably trigger freeze.
 */
export function isEntityLit(
  position: Vec3Like,
  height: number,
  lightState: LightStateManager,
  flashlight?: FlashlightBeam,
): LightQueryResult {
  const sampleHeights = [height * 0.25, height * 0.55, height * 0.88];
  let bestResult: LightQueryResult = { lit: false, source: 'none', intensity: 0 };

  for (const offsetY of sampleHeights) {
    const result = lightState.queryPoint(
      { x: position.x, y: position.y + offsetY, z: position.z },
      flashlight,
    );
    if (result.lit && result.intensity >= bestResult.intensity) {
      bestResult = result;
    }
  }

  return bestResult;
}
