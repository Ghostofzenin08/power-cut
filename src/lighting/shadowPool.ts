import type { Vec3Like } from '../world/collision';

export interface ShadowPoolCandidate {
  roomId: string;
  position: Vec3Like;
  enabled: boolean;
}

/**
 * Pure deterministic selector for dynamic nearest-room shadow pooling.
 * Assigns shadow casting to the closest `maxShadowLights` enabled room fixtures
 * relative to the active camera/player position so every room gains crisp shadows
 * while keeping total shadow maps strictly capped.
 */
export function selectShadowRooms(
  candidates: readonly ShadowPoolCandidate[],
  viewerPos: Vec3Like,
  maxShadowLights: number,
): Set<string> {
  if (maxShadowLights <= 0) {
    return new Set();
  }

  const enabled = candidates
    .filter((c) => c.enabled)
    .map((c) => {
      const dx = c.position.x - viewerPos.x;
      const dz = c.position.z - viewerPos.z;
      return {
        roomId: c.roomId,
        distSq: dx * dx + dz * dz,
      };
    });

  enabled.sort((a, b) => {
    if (a.distSq !== b.distSq) return a.distSq - b.distSq;
    return a.roomId.localeCompare(b.roomId);
  });

  const selected = new Set<string>();
  const count = Math.min(maxShadowLights, enabled.length);
  for (let i = 0; i < count; i++) {
    const item = enabled[i];
    if (item) selected.add(item.roomId);
  }
  return selected;
}
