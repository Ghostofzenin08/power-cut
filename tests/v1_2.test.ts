import { describe, expect, it } from 'vitest';
import { heightBufferToNormalRGBA } from '../src/world/normalMapMath';

describe('v1.2 Procedural Normal Map Math', () => {
  it('produces neutral tangent-space normal (128, 128, 255) for a flat heightfield', () => {
    const size = 8;
    const flat = new Uint8ClampedArray(size * size).fill(128);
    const rgba = heightBufferToNormalRGBA(flat, size, 2.0);

    expect(rgba.length).toBe(size * size * 4);
    expect(rgba[0]).toBe(128);
    expect(rgba[1]).toBe(128);
    expect(rgba[2]).toBe(255);
    expect(rgba[3]).toBe(255);
  });

  it('tilts X normal across a vertical edge step', () => {
    const size = 8;
    const heights = new Uint8ClampedArray(size * size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        heights[y * size + x] = x < 4 ? 0 : 255;
      }
    }
    const rgba = heightBufferToNormalRGBA(heights, size, 2.0);
    // At x = 3 (just left of step up), normal X should tilt negative (< 128)
    const idx = (4 * size + 3) * 4;
    expect(rgba[idx]).toBeLessThan(128);
    expect(rgba[idx + 3]).toBe(255);
  });
});
