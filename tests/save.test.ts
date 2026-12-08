import { describe, expect, it } from 'vitest';
import {
  CURRENT_SAVE_VERSION,
  parseAndMigrateSave,
  recordNightCheckpoint,
} from '../src/save/saveManager';

describe('SaveManager', () => {
  it('returns null on empty or corrupt save JSON without throwing', () => {
    expect(parseAndMigrateSave(null)).toBeNull();
    expect(parseAndMigrateSave('')).toBeNull();
    expect(parseAndMigrateSave('{invalid json')).toBeNull();
  });

  it('migrates and clamps out-of-range night numbers safely', () => {
    const raw = JSON.stringify({
      version: 0,
      currentNight: 99,
      highestNightUnlocked: -3,
      nightsCompleted: [1, 2, 2, 10],
    });
    const parsed = parseAndMigrateSave(raw);
    expect(parsed).not.toBeNull();
    expect(parsed?.version).toBe(CURRENT_SAVE_VERSION);
    expect(parsed?.currentNight).toBe(4);
    expect(parsed?.highestNightUnlocked).toBe(4);
    expect(parsed?.nightsCompleted).toEqual([1, 2, 4]);
  });

  it('records night completion checkpoints and advances currentNight', () => {
    const afterNight1 = recordNightCheckpoint(null, 1);
    expect(afterNight1.currentNight).toBe(2);
    expect(afterNight1.nightsCompleted).toEqual([1]);

    const afterNight2 = recordNightCheckpoint(afterNight1, 2);
    expect(afterNight2.currentNight).toBe(3);
    expect(afterNight2.highestNightUnlocked).toBe(3);
    expect(afterNight2.nightsCompleted).toEqual([1, 2]);
  });
});
