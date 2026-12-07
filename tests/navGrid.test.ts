import { describe, expect, it } from 'vitest';
import { createPhase1TestLevel, toggleDoor } from '../src/world/levelData';

describe('NavGrid & Phase 1 LevelState', () => {
  it('blocks closed door cells and opens them when door is toggled', () => {
    const level = createPhase1TestLevel();
    const doorCell = level.navGrid.worldToGrid(0, -4);

    expect(level.navGrid.isWalkable(doorCell.gx, doorCell.gz)).toBe(false);

    toggleDoor(level, 'door_security');
    expect(level.navGrid.isWalkable(doorCell.gx, doorCell.gz)).toBe(true);

    toggleDoor(level, 'door_security');
    expect(level.navGrid.isWalkable(doorCell.gx, doorCell.gz)).toBe(false);
  });

  it('keeps spawn cell walkable', () => {
    const level = createPhase1TestLevel();
    const spawnCell = level.navGrid.worldToGrid(level.spawn.x, level.spawn.z);
    expect(level.navGrid.isWalkable(spawnCell.gx, spawnCell.gz)).toBe(true);
  });
});
