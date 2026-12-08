import { describe, expect, it } from 'vitest';
import { LightEater } from '../src/entities/lightEater';
import { Lurker } from '../src/entities/lurker';
import { Mimic } from '../src/entities/mimic';
import type { FlashlightBeam } from '../src/lighting/lightStateManager';
import { createPhase1TestLevel, toggleDoor } from '../src/world/levelData';

describe('Additional Entities (Lurker, Mimic, Light-eater)', () => {
  it('Lurker stays in ambush until player enters proximity, and freezes when lit', () => {
    const level = createPhase1TestLevel();
    for (const room of level.rooms) {
      level.lightState.setRoomLightEnabled(room.id, false);
    }

    const lurker = new Lurker({ x: -12, z: -6 }, { ambushRadius: 5 });
    const farPlayer = { x: 0, y: 0, z: -6 };
    lurker.update(1 / 60, farPlayer, level.navGrid, level.lightState);
    expect(lurker.getSnapshot().state).toBe('ambush');

    // Player enters dark proximity -> Lurker lunges ('hunt')
    const nearPlayer = { x: -9, y: 0, z: -6 };
    lurker.update(1 / 60, nearPlayer, level.navGrid, level.lightState);
    expect(lurker.getSnapshot().state).toBe('hunt');

    // Shine flashlight -> freezes immediately
    const beam: FlashlightBeam = {
      active: true,
      origin: nearPlayer,
      direction: { x: -1, y: 0, z: 0 },
      range: 14,
      cosHalfAngle: Math.cos((20 * Math.PI) / 180),
      intensity: 1,
    };
    const frozenX = lurker.getSnapshot().x;
    for (let i = 0; i < 20; i++) {
      lurker.update(1 / 60, nearPlayer, level.navGrid, level.lightState, beam);
    }
    expect(lurker.getSnapshot().state).toBe('frozen');
    expect(lurker.getSnapshot().x).toBe(frozenX);
  });

  it('Mimic freezes when observed in FOV even in darkness, and stalks when unobserved', () => {
    const level = createPhase1TestLevel();
    for (const room of level.rooms) {
      level.lightState.setRoomLightEnabled(room.id, false);
    }

    const mimic = new Mimic({ x: -5, z: -6 });
    const playerFeet = { x: 0, y: 0, z: -6 };
    const playerEye = { x: 0, y: 1.65, z: -6 };

    // Player looking directly west (-X) at Mimic -> Mimic is observed -> frozen
    mimic.update(
      1 / 60,
      playerFeet,
      playerEye,
      { x: -1, y: 0, z: 0 },
      level.colliders,
      level.navGrid,
      level.lightState,
    );
    expect(mimic.getSnapshot().state).toBe('frozen');
    expect(mimic.getSnapshot().isObserved).toBe(true);

    // Player looks away east (+X) -> Mimic stalks closer
    const startX = mimic.getSnapshot().x;
    for (let i = 0; i < 45; i++) {
      mimic.update(
        1 / 60,
        playerFeet,
        playerEye,
        { x: 1, y: 0, z: 0 },
        level.colliders,
        level.navGrid,
        level.lightState,
      );
    }
    expect(mimic.getSnapshot().state).toBe('stalk');
    expect(mimic.getSnapshot().x).toBeGreaterThan(startX + 0.5);
  });

  it('Light-eater drains PowerGrid fuel near active room lights and is lured by flashlight', () => {
    const level = createPhase1TestLevel();
    toggleDoor(level, 'door_security');

    // Place Light-eater right under the active Main Corridor light at (0, -6)
    const eater = new LightEater({ x: 0.5, z: -6 }, { drainRadius: 3.0, fuelDrainPerSecond: 5.0 });
    const startFuel = level.powerGrid.getSnapshot().fuel;

    eater.update(1.0, level.navGrid, level.lightState, level.powerGrid);
    expect(eater.getSnapshot().state).toBe('draining');
    expect(level.powerGrid.getSnapshot().fuel).toBeCloseTo(startFuel - 5.0, 2);

    // Shine flashlight on Light-eater -> switches to 'lured' and stops draining
    const beam: FlashlightBeam = {
      active: true,
      origin: { x: 0, y: 1.5, z: -2 },
      direction: { x: 0, y: 0, z: -1 },
      range: 14,
      cosHalfAngle: Math.cos((20 * Math.PI) / 180),
      intensity: 1,
    };
    eater.update(1 / 60, level.navGrid, level.lightState, level.powerGrid, beam);
    expect(eater.getSnapshot().state).toBe('lured');
    expect(eater.getSnapshot().isDraining).toBe(false);
  });
});
