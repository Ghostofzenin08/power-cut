import { describe, expect, it } from 'vitest';
import { ShiftGraceTimer } from '../src/power/shiftGrace';
import { formatObjectiveLines } from '../src/ui/objectivesHud';
import { getNightConfig } from '../src/world/objectives';

describe('v1.1 UX, Grace Timer & HUD Formatting', () => {
  it('ShiftGraceTimer counts down, cancels early, and resets', () => {
    const grace = new ShiftGraceTimer(5.0);
    expect(grace.isActive()).toBe(true);
    expect(grace.getRemaining()).toBe(5.0);

    grace.update(2.0);
    expect(grace.isActive()).toBe(true);
    expect(grace.getRemaining()).toBe(3.0);

    grace.cancel();
    expect(grace.isActive()).toBe(false);
    expect(grace.getRemaining()).toBe(0);

    grace.reset(5.0);
    expect(grace.isActive()).toBe(true);
    grace.update(6.0);
    expect(grace.isActive()).toBe(false);
  });

  it('formatObjectiveLines formats compact single-line HUD strings', () => {
    const night = getNightConfig(1);
    const lines = formatObjectiveLines(
      {
        nightNumber: 1,
        title: night.title,
        carriedFuses: 1,
        installedFuses: 0,
        requiredFuses: 2,
        collectedKeycards: [],
        breakerRestored: false,
        exitUnlocked: false,
        shiftComplete: false,
      },
      night,
    );

    expect(lines[0]).toBe('NIGHT 1: GRID FAILURE');
    expect(lines[1]).toBe('Fuses: 0/2 installed (Carry: 1)');
    expect(lines[2]).toBe('[ ] Lab Keycard');
    expect(lines[3]).toBe('[ ] Breaker: Generator Bay Panel');
  });
});
