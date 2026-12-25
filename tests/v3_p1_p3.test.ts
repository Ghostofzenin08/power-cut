import { describe, expect, it } from 'vitest';
import { Stalker } from '../src/entities/stalker';
import { createFacilityLevel, peekDoor, toggleDoor } from '../src/world/levelData';

describe('v3.0 Phase 1 & 3 — Silent Door Peeking & Door-Pounding Stalker', () => {
  it('peekDoor cracks a closed door silently to 32%, lets light pass, and keeps collider active', () => {
    const level = createFacilityLevel(1, 'peek-test', { lockDoors: false });
    const secDoor = level.doors.find((d) => d.id === 'door_security');
    expect(secDoor).toBeDefined();
    if (!secDoor) return;

    expect(secDoor.isOpen).toBe(false);
    expect(secDoor.collider.active).toBe(true);
    expect(secDoor.collider.blocksLight).toBe(true);

    // Peek opens visual gap to 0.32 while keeping physical barrier sealed and letting flashlight shine through
    const peekRes = peekDoor(level, 'door_security');
    expect(peekRes.peeked).toBe(true);
    expect(secDoor.isOpen).toBe(false);
    expect(secDoor.openFraction).toBeCloseTo(0.32, 2);
    expect(secDoor.collider.active).toBe(true);
    expect(secDoor.collider.blocksLight).toBe(false);

    // Peeking again closes the gap cleanly
    const closePeek = peekDoor(level, 'door_security');
    expect(closePeek.peeked).toBe(false);
    expect(secDoor.openFraction).toBe(0);
    expect(secDoor.collider.blocksLight).toBe(true);

    // Full toggle opens to 1.0 and disables collider
    toggleDoor(level, 'door_security');
    expect(secDoor.isOpen).toBe(true);
    expect(secDoor.openFraction).toBe(1.0);
    expect(secDoor.collider.active).toBe(false);
  });

  it('Stalker violently pounds a closed bulkhead door when blocked from reaching the player', () => {
    const level = createFacilityLevel(1, 'pound-test', { lockDoors: false });
    for (const r of level.rooms) {
      level.lightState.setRoomLightEnabled(r.id, false);
    }

    // Place Stalker immediately outside the closed Security Door (z = -4.8) while player stands inside (z = -2.0)
    const stalker = new Stalker({ x: 0, z: -4.8 });
    let poundedId: string | null = null;
    for (let i = 0; i < 15; i++) {
      stalker.update(
        1 / 60,
        { x: 0, y: 0, z: -2.0 },
        level.navGrid,
        level.lightState,
        undefined,
        undefined,
        { doors: level.doors },
      );
      const snap = stalker.getSnapshot();
      if (snap.justPoundedDoorId) {
        poundedId = snap.justPoundedDoorId;
        break;
      }
    }

    expect(poundedId).toBe('door_security');
  });
});
