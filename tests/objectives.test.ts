import { describe, expect, it } from 'vitest';
import { createFacilityLevel, toggleDoor } from '../src/world/levelData';

describe('Objectives, Keycards & Multi-Night Facility', () => {
  it('places fuses, keycards, and entities deterministically from seed', () => {
    const a = createFacilityLevel(2, 'seed-alpha');
    const b = createFacilityLevel(2, 'seed-alpha');

    expect(a.objectives.items).toEqual(b.objectives.items);
    expect(a.entitySpawns).toEqual(b.entitySpawns);
  });

  it('never spawns Lab Keycard behind the locked Research Lab door', () => {
    for (let i = 0; i < 15; i++) {
      const level = createFacilityLevel(1, `softlock-check-${i}`);
      const labKey = level.objectives.items.find((it) => it.keycardId === 'key_lab');
      expect(labKey).toBeDefined();
      // Research Lab is x in [-6, 6] and z in [-16, -8]
      const inResearchLab =
        labKey !== undefined &&
        labKey.x >= -6 &&
        labKey.x <= 6 &&
        labKey.z >= -16 &&
        labKey.z <= -8;
      expect(inResearchLab).toBe(false);
    }
  });

  it('completes Night 1 end-to-end: keycard -> fuses -> breaker -> exit', () => {
    const level = createFacilityLevel(1, 'night-1-test');

    // Lab door is locked initially
    const lockedAttempt = toggleDoor(level, 'door_lab');
    expect(lockedAttempt.door).toBeNull();
    expect(lockedAttempt.lockedReason).toBe('key_lab');

    // Exit cannot be used before breaker is restored
    expect(level.objectives.tryExit()).toBe(false);

    // Collect Lab Keycard & all required fuses
    const labKey = level.objectives.items.find((i) => i.keycardId === 'key_lab');
    expect(labKey).toBeDefined();
    if (labKey) level.objectives.collectItem(labKey.id);

    const unlockedAttempt = toggleDoor(level, 'door_lab');
    expect(unlockedAttempt.door?.isOpen).toBe(true);

    const fuses = level.objectives.items.filter((i) => i.kind === 'fuse');
    expect(fuses.length).toBe(level.night.requiredFuses);
    for (const fuse of fuses) {
      level.objectives.collectItem(fuse.id);
    }

    // Install fuses into Main Breaker Panel
    const installed = level.objectives.insertFusesIntoBreaker();
    expect(installed).toBe(level.night.requiredFuses);
    expect(level.objectives.isBreakerRestored()).toBe(true);

    // Exit Airlock now succeeds
    expect(level.objectives.tryExit()).toBe(true);
    expect(level.objectives.getSnapshot().shiftComplete).toBe(true);
  });
});
