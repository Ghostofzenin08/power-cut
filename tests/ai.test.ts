import { describe, expect, it } from 'vitest';
import { isEntityLit } from '../src/ai/freezeDetection';
import { findPath } from '../src/ai/pathfinding';
import { Stalker } from '../src/entities/stalker';
import type { FlashlightBeam } from '../src/lighting/lightStateManager';
import { createPhase1TestLevel, toggleDoor } from '../src/world/levelData';

describe('Entity AI Core & Stalker', () => {
  it('finds a path around closed doors and through open doors via NavGrid A*', () => {
    const level = createPhase1TestLevel();

    // Closed door blocks path from Security Office to Main Corridor
    const blocked = findPath(level.navGrid, { x: 0, z: 1 }, { x: 0, z: -6 });
    expect(blocked.length).toBe(0);

    // Open security door -> valid path
    toggleDoor(level, 'door_security');
    const openPath = findPath(level.navGrid, { x: 0, z: 1 }, { x: 0, z: -6 });
    expect(openPath.length).toBeGreaterThan(2);
  });

  it('detects entity illumination via multi-point room light and flashlight LOS', () => {
    const level = createPhase1TestLevel();
    for (const room of level.rooms) {
      level.lightState.setRoomLightEnabled(room.id, false);
    }

    const pos = { x: 0, y: 0, z: -6 };
    expect(isEntityLit(pos, 1.95, level.lightState).lit).toBe(false);

    // Aim flashlight from (0, 1.5, -2) north (-Z) through closed security door at z=-4
    const beam: FlashlightBeam = {
      active: true,
      origin: { x: 0, y: 1.5, z: -2 },
      direction: { x: 0, y: 0, z: -1 },
      range: 14,
      cosHalfAngle: Math.cos((19 * Math.PI) / 180),
      intensity: 1,
    };

    // Blocked by closed door
    expect(isEntityLit(pos, 1.95, level.lightState, beam).lit).toBe(false);

    // Open door -> head/torso lit -> entity is lit
    toggleDoor(level, 'door_security');
    expect(isEntityLit(pos, 1.95, level.lightState, beam).lit).toBe(true);
  });

  it('freezes Stalker in light and advances in darkness to catch player', () => {
    const level = createPhase1TestLevel();
    for (const room of level.rooms) {
      level.lightState.setRoomLightEnabled(room.id, false);
    }
    toggleDoor(level, 'door_security');
    toggleDoor(level, 'door_generator');

    const stalker = new Stalker({ x: 6, z: -6 }, { retreatAfterLitSeconds: 3 });
    const playerPos = { x: 0, y: 0, z: -6 };

    // Lit by flashlight -> freezes immediately and does not move
    const beam: FlashlightBeam = {
      active: true,
      origin: playerPos,
      direction: { x: 1, y: 0, z: 0 },
      range: 14,
      cosHalfAngle: Math.cos((20 * Math.PI) / 180),
      intensity: 1,
    };

    const startX = stalker.getSnapshot().x;
    for (let i = 0; i < 30; i++) {
      stalker.update(1 / 60, playerPos, level.navGrid, level.lightState, beam);
    }
    expect(stalker.getSnapshot().state).toBe('frozen');
    expect(stalker.getSnapshot().x).toBe(startX);

    // Turn off flashlight -> hunts and moves closer to player
    const offBeam: FlashlightBeam = { ...beam, active: false, intensity: 0 };
    for (let i = 0; i < 60; i++) {
      stalker.update(1 / 60, playerPos, level.navGrid, level.lightState, offBeam);
    }
    expect(stalker.getSnapshot().state).toBe('hunt');
    expect(stalker.getSnapshot().x).toBeLessThan(startX - 1.0);
  });

  it('transitions Stalker to retreat after sustained illumination', () => {
    const level = createPhase1TestLevel();
    for (const room of level.rooms) {
      level.lightState.setRoomLightEnabled(room.id, false);
    }
    const stalker = new Stalker(
      { x: 3, z: -6 },
      { retreatAfterLitSeconds: 1.0, retreatDuration: 2.0 },
    );
    const playerPos = { x: 0, y: 0, z: -6 };

    const beam: FlashlightBeam = {
      active: true,
      origin: playerPos,
      direction: { x: 1, y: 0, z: 0 },
      range: 14,
      cosHalfAngle: Math.cos((20 * Math.PI) / 180),
      intensity: 1,
    };

    // Hold light for > 1.0s
    for (let i = 0; i < 70; i++) {
      stalker.update(1 / 60, playerPos, level.navGrid, level.lightState, beam);
    }
    // Cut light -> enters retreat
    const offBeam: FlashlightBeam = { ...beam, active: false, intensity: 0 };
    stalker.update(1 / 60, playerPos, level.navGrid, level.lightState, offBeam);
    expect(stalker.getSnapshot().state).toBe('retreat');
  });
});
