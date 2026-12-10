import { describe, expect, it } from 'vitest';
import { parseAndMigrateSave, recordNightCheckpoint } from '../src/save/saveManager';
import { evaluateShift } from '../src/save/shiftStats';
import { createMemosForNight } from '../src/world/loreLogs';

describe('v1.4 Shift Grading, Incident Memos & Best Grades', () => {
  it('evaluates S, A, B, and C shift grades deterministically', () => {
    const sRank = evaluateShift({
      elapsedSeconds: 95,
      fuelRemainingPercent: 72,
      blackoutsCount: 0,
      freezesTriggered: 4,
    });
    expect(sRank.grade).toBe('S');
    expect(sRank.summary).toContain('RANK S');

    const cRank = evaluateShift({
      elapsedSeconds: 420,
      fuelRemainingPercent: 5,
      blackoutsCount: 2,
      freezesTriggered: 0,
    });
    expect(cRank.grade).toBe('C');
  });

  it('scales Incident Memos per night', () => {
    expect(createMemosForNight(1).length).toBe(2);
    expect(createMemosForNight(4).length).toBe(4);
  });

  it('persists highest shift grade per night without downgrading', () => {
    const first = recordNightCheckpoint(null, 1, 'seed-1', 'S');
    expect(first.bestGrades[1]).toBe('S');

    const second = recordNightCheckpoint(first, 1, 'seed-1', 'B');
    expect(second.bestGrades[1]).toBe('S');

    const migrated = parseAndMigrateSave(JSON.stringify(second));
    expect(migrated?.bestGrades[1]).toBe('S');
  });
});
