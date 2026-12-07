import { describe, expect, it } from 'vitest';
import { applyDeadzone, computeDigitalMoveAxes } from '../src/core/input';

describe('Input math helpers', () => {
  it('applies deadzone and rescales remaining range', () => {
    expect(applyDeadzone(0.1, 0.15)).toBe(0);
    expect(applyDeadzone(-0.14, 0.15)).toBe(0);
    expect(applyDeadzone(1, 0.15)).toBeCloseTo(1, 5);
    expect(applyDeadzone(-1, 0.15)).toBeCloseTo(-1, 5);
    expect(applyDeadzone(0.575, 0.15)).toBeCloseTo(0.5, 5);
  });

  it('normalizes diagonal digital movement', () => {
    const diag = computeDigitalMoveAxes({
      forward: true,
      backward: false,
      left: false,
      right: true,
      sprint: false,
      crouch: false,
    });
    expect(Math.hypot(diag.x, diag.y)).toBeCloseTo(1, 5);
  });
});
