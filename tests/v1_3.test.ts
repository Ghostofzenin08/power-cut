import { describe, expect, it } from 'vitest';
import type { InputSnapshot } from '../src/core/input';
import { PlayerController } from '../src/entities/playerController';
import { Stalker } from '../src/entities/stalker';
import { CctvSystem } from '../src/world/cctvSystem';
import { createFacilityLevel } from '../src/world/levelData';

function makeInput(overrides: Partial<InputSnapshot> = {}): InputSnapshot {
  return {
    moveX: 0,
    moveY: 0,
    lookDeltaX: 0,
    lookDeltaY: 0,
    sprint: false,
    crouch: false,
    interactPressed: false,
    altInteractPressed: false,
    flashlightPressed: false,
    restartPressed: false,
    nextNightPressed: false,
    pausePressed: false,
    debugTogglePressed: false,
    lightDebugTogglePressed: false,
    powerEventTestPressed: false,
    postProcessTogglePressed: false,
    muteTogglePressed: false,
    pointerLocked: true,
    gamepadConnected: false,
    touchActive: false,
    ...overrides,
  };
}

describe('v1.3 CCTV Hook, Battery Recovery & Stamina', () => {
  it('CctvSystem requires power, cycles cameras, and freezes Stalker via IR floodlight', () => {
    const cctv = new CctvSystem();
    expect(cctv.open(false)).toBe(false);
    expect(cctv.open(true)).toBe(true);
    expect(cctv.getCurrentCamera().code).toBe('CAM 01');

    cctv.nextCamera();
    expect(cctv.getCurrentCamera().code).toBe('CAM 02');
    cctv.prevCamera();
    expect(cctv.getCurrentCamera().code).toBe('CAM 01');

    const level = createFacilityLevel(1, 'cctv-test');
    for (const room of level.rooms) {
      level.lightState.setRoomLightEnabled(room.id, false);
    }

    // Place Stalker in Main Corridor directly under CAM 01's IR floodlight
    const stalker = new Stalker({ x: -2, z: -5.5 });
    const irBeam = cctv.getActiveIrBeam();
    expect(irBeam).toBeDefined();

    stalker.update(
      1 / 60,
      { x: 0, y: 0, z: 2 },
      level.navGrid,
      level.lightState,
      undefined,
      irBeam,
    );
    expect(stalker.getSnapshot().state).toBe('frozen');

    // Turning off IR floodlight unfreezes Stalker
    cctv.toggleIrFloodlight();
    expect(cctv.getActiveIrBeam()).toBeUndefined();
  });

  it('PlayerController drains stamina when sprinting and enforces exhaustion recovery', () => {
    const level = createFacilityLevel(1, 'stamina-test');
    const player = new PlayerController({ x: 0, z: 0 });

    // Sprint until exhausted -> drains stamina to 0 and locks sprint until >= 25%
    for (let i = 0; i < 240 && !player.isExhausted; i++) {
      player.update(1 / 60, makeInput({ moveY: 1, sprint: true }), level.colliders);
    }
    expect(player.staminaPercent).toBe(0);
    expect(player.isExhausted).toBe(true);

    // Stop sprinting for 2 seconds -> regens above 25 and clears exhaustion
    for (let i = 0; i < 120; i++) {
      player.update(1 / 60, makeInput({ moveY: 0, sprint: false }), level.colliders);
    }
    expect(player.staminaPercent).toBeGreaterThanOrEqual(25);
    expect(player.isExhausted).toBe(false);
  });

  it('Facility level registers 180W Charging Dock and seeds 2 Spare Battery Cells', () => {
    const level = createFacilityLevel(1, 'dock-test');
    const dock = level.powerGrid.getConsumer(level.chargingDock.id);
    expect(dock).toBeDefined();
    expect(dock?.baseWatts).toBe(180);

    const batteries = level.objectives.items.filter((i) => i.kind === 'battery');
    expect(batteries.length).toBe(2);
  });
});
