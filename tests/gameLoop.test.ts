import { describe, expect, it, vi } from 'vitest';
import { FixedTimestepStepper } from '../src/core/gameLoop';

describe('FixedTimestepStepper', () => {
  it('runs exact fixed steps and returns interpolation alpha', () => {
    const stepper = new FixedTimestepStepper({ fixedDt: 1 / 60, maxFrameDt: 0.1 });
    const stepFn = vi.fn();

    // 2.5 frames at 60Hz -> 2 steps, alpha ~ 0.5
    const alpha = stepper.advance(2.5 / 60, stepFn);

    expect(stepFn).toHaveBeenCalledTimes(2);
    expect(stepFn).toHaveBeenCalledWith(1 / 60);
    expect(alpha).toBeCloseTo(0.5, 5);
    expect(stepper.ticks).toBe(2);
  });

  it('clamps huge frame deltas to prevent spiral of death', () => {
    const stepper = new FixedTimestepStepper({ fixedDt: 1 / 60, maxFrameDt: 0.1 });
    const stepFn = vi.fn();

    // Simulate a 5-second tab switch pause -> clamped to 0.1s (6 ticks)
    stepper.advance(5.0, stepFn);

    expect(stepFn).toHaveBeenCalledTimes(6);
    expect(stepper.ticks).toBe(6);
  });
});
