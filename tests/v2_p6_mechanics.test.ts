import { describe, expect, it } from 'vitest';
import { NoiseSystem } from '../src/ai/noiseSystem';
import { Stalker } from '../src/entities/stalker';
import { FlareSystem } from '../src/lighting/flareSystem';
import { Flashlight } from '../src/lighting/flashlight';
import { HidingSystem } from '../src/world/hidingSystem';
import { createFacilityLevel } from '../src/world/levelData';

describe('v2.0 Phase 6 — Noise AI, Flares, Lockers & Overclocked Strobe', () => {
  it('NoiseSystem emits decaying acoustic events and returns loudest heard sound', () => {
    const noise = new NoiseSystem();
    noise.emit({ x: 0, y: 0, z: -6 }, 10, 'door', 1.0, 2.0);
    noise.emit({ x: 8, y: 0, z: -6 }, 6, 'sprint', 0.8, 2.0);

    const heardNearDoor = noise.queryLoudestHeard({ x: 1, y: 0, z: -6 });
    expect(heardNearDoor?.kind).toBe('door');

    const tooFar = noise.queryLoudestHeard({ x: -13, y: 0, z: -6 });
    expect(tooFar).toBeNull();

    noise.update(2.5);
    expect(noise.getActiveEvents().length).toBe(0);
  });

  it('Emergency Chemical Flare creates a radial light zone that freezes Stalker in darkness', () => {
    const level = createFacilityLevel(1, 'flare-test', { lockDoors: false });
    for (const r of level.rooms) {
      level.lightState.setRoomLightEnabled(r.id, false);
    }

    const flares = new FlareSystem(3);
    const thrown = flares.throwFlare({ x: 0, y: 1.5, z: -6 }, { x: 0, y: -0.2, z: -1 });
    expect(thrown).not.toBeNull();
    expect(flares.flaresRemaining).toBe(2);

    // Let flare bounce & settle
    for (let i = 0; i < 60; i++) {
      flares.update(1 / 60, level.colliders);
    }
    const active = flares.getActiveFlares()[0];
    expect(active).toBeDefined();
    if (!active) return;

    const stalker = new Stalker({ x: active.x + 1.5, z: active.z });
    stalker.update(
      1 / 60,
      { x: 0, y: 0, z: 2 },
      level.navGrid,
      level.lightState,
      undefined,
      undefined,
      { pointLights: flares.getLightZones() },
    );
    expect(stalker.getSnapshot().state).toBe('frozen');
  });

  it('Overclocked Strobe Burst consumes 15% battery and forces immediate Stalker retreat', () => {
    const fl = new Flashlight();
    expect(fl.strobeReady).toBe(true);
    expect(fl.triggerStrobeBurst()).toBe(true);
    expect(fl.batteryPercent).toBeCloseTo(85, 1);
    expect(fl.isStrobeActive).toBe(true);
    expect(fl.strobeReady).toBe(false);

    const level = createFacilityLevel(1, 'strobe-test', { lockDoors: false });
    for (const r of level.rooms) {
      level.lightState.setRoomLightEnabled(r.id, false);
    }

    const stalker = new Stalker({ x: 0, z: -7.0 });
    const strobeBeam = {
      active: true,
      origin: { x: 0, y: 1.5, z: -4.6 },
      direction: { x: 0, y: 0, z: -1 },
      range: 14,
      cosHalfAngle: fl.cosHalfAngle,
      intensity: fl.intensity,
      strobeBurst: true,
    };

    // Hit with strobe burst for a single tick (normally takes 5.5s!)
    stalker.update(1 / 60, { x: 0, y: 0, z: -4.6 }, level.navGrid, level.lightState, strobeBeam);
    expect(stalker.getSnapshot().state).toBe('frozen');

    // Immediately after strobe turns off, Stalker transitions straight to retreat!
    stalker.update(1 / 60, { x: 0, y: 0, z: -4.6 }, level.navGrid, level.lightState, undefined);
    expect(stalker.getSnapshot().state).toBe('retreat');
  });

  it('HidingSystem enters/exits locker cleanly and protects player from Stalker catch', () => {
    const hiding = new HidingSystem();
    const locker = { id: 'locker_corridor', label: 'Corridor Locker', x: -7.45, z: -4.6, facingYaw: 0 };
    hiding.enter(locker, { x: -7.0, y: 0, z: -4.6 });
    expect(hiding.isHiding()).toBe(true);
    hiding.setHoldingBreath(true);
    expect(hiding.getState().holdingBreath).toBe(true);

    const level = createFacilityLevel(1, 'hide-test', { lockDoors: false });
    for (const r of level.rooms) {
      level.lightState.setRoomLightEnabled(r.id, false);
    }
    const stalker = new Stalker({ x: -7.2, z: -4.6 });
    stalker.update(
      1 / 60,
      { x: -7.0, y: 0, z: -4.6 },
      level.navGrid,
      level.lightState,
      undefined,
      undefined,
      { playerHidden: true },
    );
    expect(stalker.getSnapshot().caughtPlayer).toBe(false);

    const backPos = hiding.exit();
    expect(backPos.x).toBeCloseTo(-7.0, 2);
    expect(hiding.isHiding()).toBe(false);
  });
});
