import { describe, expect, it } from 'vitest';
import {
  canOccupyHeight,
  raycastColliders,
  resolveHorizontalCollision,
  type AABBCollider,
} from '../src/world/collision';

describe('AABB collision & raycast', () => {
  const wall: AABBCollider = {
    id: 'wall',
    minX: -1,
    maxX: 1,
    minY: 0,
    maxY: 3,
    minZ: -1,
    maxZ: 1,
    active: true,
  };

  it('pushes player circle out of solid AABB', () => {
    const resolved = resolveHorizontalCollision(0.9, 0.2, 0.35, 0, 1.8, [wall]);
    expect(resolved.x).toBeGreaterThanOrEqual(1.349);
  });

  it('ignores inactive colliders (e.g. open doors)', () => {
    const openDoor: AABBCollider = { ...wall, active: false };
    const resolved = resolveHorizontalCollision(0, 0, 0.35, 0, 1.8, [openDoor]);
    expect(resolved.x).toBe(0);
    expect(resolved.z).toBe(0);
  });

  it('blocks standing up under low overhead beams', () => {
    const lowBeam: AABBCollider = {
      id: 'beam',
      minX: -2,
      maxX: 2,
      minY: 1.3,
      maxY: 3.0,
      minZ: -2,
      maxZ: 2,
      active: true,
    };
    expect(canOccupyHeight(0, 0, 0.35, 0, 1.15, [lowBeam])).toBe(true);
    expect(canOccupyHeight(0, 0, 0.35, 0, 1.8, [lowBeam])).toBe(false);
  });

  it('raycasts active colliders accurately', () => {
    const hit = raycastColliders({ x: 0, y: 1, z: 3 }, { x: 0, y: 0, z: -1 }, 5, [wall]);
    expect(hit.hit).toBe(true);
    expect(hit.colliderId).toBe('wall');
    expect(hit.distance).toBeCloseTo(2.0, 4);
  });
});
