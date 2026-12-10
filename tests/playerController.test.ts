import { describe, expect, it } from 'vitest';
import type { InputSnapshot } from '../src/core/input';
import { PlayerController } from '../src/entities/playerController';
import { createPhase1TestLevel, toggleDoor } from '../src/world/levelData';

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

describe('PlayerController', () => {
  it('prevents clipping through closed security door, allows passage when opened', () => {
    const level = createPhase1TestLevel();
    const player = new PlayerController({ x: 0, z: -2.8, yaw: 0 });
    const dt = 1 / 60;

    // Walk forward (-Z) into closed door at z = -4
    for (let i = 0; i < 90; i++) {
      player.update(dt, makeInput({ moveY: 1 }), level.colliders);
    }
    expect(player.getFeetPosition().z).toBeGreaterThan(-4);

    // Open security door and continue walking forward into corridor
    toggleDoor(level, 'door_security');
    for (let i = 0; i < 90; i++) {
      player.update(dt, makeInput({ moveY: 1 }), level.colliders);
    }
    expect(player.getFeetPosition().z).toBeLessThan(-4.5);
  });

  it('requires crouching to pass under the storage room duct and prevents standing under it', () => {
    const level = createPhase1TestLevel();
    // Place player just east of the storage duct (x = -11, z = -6)
    const player = new PlayerController({ x: -9.8, z: -6.0, yaw: Math.PI / 2 });
    const dt = 1 / 60;

    // Standing walk west (-X) should stop before x = -11 + 0.4 + 0.35 = -10.25
    for (let i = 0; i < 60; i++) {
      player.update(dt, makeInput({ moveY: 1 }), level.colliders);
    }
    expect(player.getFeetPosition().x).toBeGreaterThan(-10.35);

    // Crouch and walk underneath the duct (center at x = -11.0, width 0.8)
    for (let i = 0; i < 25; i++) {
      player.update(dt, makeInput({ moveY: 1, crouch: true }), level.colliders);
    }
    expect(player.getFeetPosition().x).toBeLessThan(-10.7);
    expect(player.getFeetPosition().x).toBeGreaterThan(-11.4);
    expect(player.crouching).toBe(true);

    // Release crouch while still under the duct -> stays crouched
    player.update(dt, makeInput({ crouch: false }), level.colliders);
    expect(player.crouching).toBe(true);
  });
});
