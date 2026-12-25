import { describe, expect, it } from 'vitest';
import { FacilityEnvironmentIbl } from '../src/lighting/environmentIbl';
import { computeFlashlightCookieValue } from '../src/lighting/flashlightGobo';
import { selectShadowRooms } from '../src/lighting/shadowPool';
import { tileableFbm2D } from '../src/world/noise2d';
import { computeWorldUvRepeat } from '../src/world/proceduralTextures';

describe('v2.0 Phase 1 & 2 — Lighting Math, Shadow Pool, Noise & World UVs', () => {
  it('computes realistic radial tactical flashlight gobo falloff', () => {
    const center = computeFlashlightCookieValue(0, 0);
    const mid = computeFlashlightCookieValue(0.45, 0);
    const rim = computeFlashlightCookieValue(0.95, 0);
    const outside = computeFlashlightCookieValue(1.05, 0);

    expect(center).toBeGreaterThan(0.85);
    expect(mid).toBeGreaterThan(0.1);
    expect(mid).toBeLessThan(center);
    expect(rim).toBeLessThan(mid);
    expect(outside).toBe(0);
  });

  it('dynamically pools shadow casters to the closest enabled rooms', () => {
    const rooms = [
      { roomId: 'security_office', position: { x: 0, y: 3, z: 0 }, enabled: true },
      { roomId: 'main_corridor', position: { x: 0, y: 3, z: -6 }, enabled: true },
      { roomId: 'generator_bay', position: { x: 11.5, y: 3, z: -6 }, enabled: true },
      { roomId: 'storage_room', position: { x: -11, y: 3, z: -6 }, enabled: false },
    ];

    const nearGen = selectShadowRooms(rooms, { x: 10, y: 0, z: -6 }, 2);
    expect(nearGen.size).toBe(2);
    expect(nearGen.has('generator_bay')).toBe(true);
    expect(nearGen.has('main_corridor')).toBe(true);
    expect(nearGen.has('security_office')).toBe(false);

    // Disabled room is never selected even if closest
    const nearStor = selectShadowRooms(rooms, { x: -11, y: 0, z: -6 }, 1);
    expect(nearStor.has('storage_room')).toBe(false);
    expect(nearStor.has('main_corridor')).toBe(true);
  });

  it('scales IBL environment intensity smoothly with facility power state', () => {
    const full = FacilityEnvironmentIbl.computeIntensity(1.0, false);
    const brownout = FacilityEnvironmentIbl.computeIntensity(0.55, false);
    const blackout = FacilityEnvironmentIbl.computeIntensity(0, true);
    expect(full).toBeGreaterThan(brownout);
    expect(brownout).toBeGreaterThan(blackout);
    expect(blackout).toBeGreaterThan(0);
  });

  it('generates deterministic tileable 2D FBM noise in [0, 1]', () => {
    const a = tileableFbm2D(0.25, 0.75, 4, 4, 100);
    const b = tileableFbm2D(0.25, 0.75, 4, 4, 100);
    const wrapped = tileableFbm2D(1.25, 1.75, 4, 4, 100);
    expect(a).toBeCloseTo(b, 6);
    expect(a).toBeCloseTo(wrapped, 6);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThanOrEqual(1);
  });

  it('computes clean world-space UV repeat counts without stretching', () => {
    expect(computeWorldUvRepeat(16, 2.6)).toBeGreaterThan(computeWorldUvRepeat(4, 2.6));
    expect(computeWorldUvRepeat(1, 2.6)).toBe(1);
  });
});
