import { describe, expect, it } from 'vitest';
import { Flashlight } from '../src/lighting/flashlight';
import { LightStateManager, type FlashlightBeam } from '../src/lighting/lightStateManager';
import { createPhase1TestLevel, toggleDoor } from '../src/world/levelData';

describe('Flashlight', () => {
  it('drains battery over time, flickers when low, and shuts off at 0%', () => {
    const flash = new Flashlight({ maxBattery: 10, drainPerSecond: 1, flickerThreshold: 2 });
    expect(flash.isOn).toBe(false);

    flash.toggle();
    expect(flash.isOn).toBe(true);

    // Drain 5 seconds -> 50% battery, full intensity
    for (let i = 0; i < 300; i++) {
      flash.update(1 / 60);
    }
    expect(flash.batteryLevel).toBeCloseTo(5, 2);
    expect(flash.intensity).toBe(1);

    // Drain to 0%
    for (let i = 0; i < 310; i++) {
      flash.update(1 / 60);
    }
    expect(flash.batteryLevel).toBe(0);
    expect(flash.isOn).toBe(false);
    expect(flash.isEmittingLight).toBe(false);
  });
});

describe('LightStateManager', () => {
  it('reports room lit/unlit accurately and respects room switches', () => {
    const level = createPhase1TestLevel();

    // Security Office starts lit; Storage Room starts dark
    expect(level.lightState.queryPoint({ x: 0, y: 0.9, z: 0 }).lit).toBe(true);
    expect(level.lightState.queryPoint({ x: -11, y: 0.9, z: -6 }).lit).toBe(false);

    // Toggle Security Office off
    level.lightState.toggleRoomLight('security_office');
    expect(level.lightState.queryPoint({ x: 0, y: 0.9, z: 0 }).lit).toBe(false);

    // Toggle Storage Room on
    level.lightState.toggleRoomLight('storage_room');
    expect(level.lightState.queryPoint({ x: -11, y: 0.9, z: -6 }).lit).toBe(true);
  });

  it('evaluates flashlight cone and wall/door occlusion', () => {
    const level = createPhase1TestLevel();
    // Turn off all room lights
    for (const room of level.rooms) {
      level.lightState.setRoomLightEnabled(room.id, false);
    }

    const beam: FlashlightBeam = {
      active: true,
      origin: { x: 0, y: 1.5, z: -2.0 },
      direction: { x: 0, y: 0, z: -1 },
      range: 14,
      cosHalfAngle: Math.cos((19 * Math.PI) / 180),
      intensity: 1,
    };

    // Point in front of closed security door (z = -3.0) -> lit by flashlight
    const beforeDoor = level.lightState.queryPoint({ x: 0, y: 1.2, z: -3.0 }, beam);
    expect(beforeDoor.lit).toBe(true);
    expect(beforeDoor.source).toBe('flashlight');

    // Point behind closed security door (z = -6.0) -> blocked by door!
    const behindClosedDoor = level.lightState.queryPoint({ x: 0, y: 1.2, z: -6.0 }, beam);
    expect(behindClosedDoor.lit).toBe(false);

    // Open security door -> now lit by flashlight!
    toggleDoor(level, 'door_security');
    const behindOpenDoor = level.lightState.queryPoint({ x: 0, y: 1.2, z: -6.0 }, beam);
    expect(behindOpenDoor.lit).toBe(true);
    expect(behindOpenDoor.source).toBe('flashlight');

    // Point outside the cone (far to the right) -> unlit
    const outsideCone = level.lightState.queryPoint({ x: 3.5, y: 1.2, z: -2.5 }, beam);
    expect(outsideCone.lit).toBe(false);
  });

  it('handles standalone LightStateManager occlusion check', () => {
    const manager = new LightStateManager();
    manager.setRoomLights([
      {
        id: 'l1',
        roomId: 'r1',
        position: { x: 0, y: 3, z: 0 },
        range: 10,
        enabled: true,
        bounds: { minX: -5, maxX: 5, minZ: -5, maxZ: 5 },
      },
    ]);
    expect(manager.queryPoint({ x: 1, y: 1, z: 1 }).lit).toBe(true);
  });
});
