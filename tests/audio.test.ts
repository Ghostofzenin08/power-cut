import { describe, expect, it } from 'vitest';
import { computeSpatialBalance, computeThreatTension } from '../src/audio/spatialMath';

describe('Spatial Audio & Threat Tension', () => {
  it('computes threat tension monotonically with nearest entity distance', () => {
    const player = { x: 0, y: 0, z: 0 };
    expect(computeThreatTension(player, [])).toBe(0);
    expect(computeThreatTension(player, [{ x: 20, y: 0, z: 0 }])).toBe(0);
    expect(computeThreatTension(player, [{ x: 1, y: 0, z: 0 }])).toBe(1);

    const mid = computeThreatTension(player, [{ x: 7, y: 0, z: 0 }]);
    const close = computeThreatTension(player, [{ x: 3.5, y: 0, z: 0 }]);
    expect(mid).toBeGreaterThan(0);
    expect(close).toBeGreaterThan(mid);
  });

  it('computes directional stereo panning relative to listener yaw', () => {
    const listener = { x: 0, y: 1.65, z: 0 };

    // Facing -Z (yaw = 0): +X is right (+1), -X is left (-1), -Z is center (0)
    expect(computeSpatialBalance(listener, 0, { x: 5, y: 1, z: 0 }).pan).toBeCloseTo(1, 4);
    expect(computeSpatialBalance(listener, 0, { x: -5, y: 1, z: 0 }).pan).toBeCloseTo(-1, 4);
    expect(computeSpatialBalance(listener, 0, { x: 0, y: 1, z: -5 }).pan).toBeCloseTo(0, 4);

    // Facing +X (yaw = -PI/2): +Z is right (+1)
    const turned = computeSpatialBalance(listener, -Math.PI / 2, { x: 0, y: 1, z: 5 });
    expect(turned.pan).toBeCloseTo(1, 4);
  });
});
