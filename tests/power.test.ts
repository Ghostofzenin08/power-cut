import { describe, expect, it } from 'vitest';
import { PowerGrid } from '../src/power/powerGrid';
import { createPhase1TestLevel, syncLightingFromPower, toggleDoor } from '../src/world/levelData';

describe('PowerGrid', () => {
  it('never produces negative fuel, load, or capacity', () => {
    const grid = new PowerGrid({ initialFuel: 5, baseCapacityWatts: 500 });
    grid.registerConsumer({
      id: 'c1',
      label: 'Light',
      category: 'light',
      priority: 2,
      baseWatts: 200,
      requestedOn: true,
    });

    const snap = grid.update(9999);
    expect(snap.fuel).toBe(0);
    expect(snap.loadWatts).toBe(0);
    expect(snap.capacityWatts).toBe(0);
    expect(snap.isBlackout).toBe(true);

    // Refueling with negative or positive values stays clamped safely
    grid.refuel(-50);
    expect(grid.getSnapshot().fuel).toBe(0);
    grid.refuel(500);
    expect(grid.getSnapshot().fuel).toBe(grid.maxFuel);
  });

  it('sheds consumers in strict priority order (terminal -> light -> door)', () => {
    const grid = new PowerGrid({ initialFuel: 100, baseCapacityWatts: 500 });
    grid.registerConsumer({
      id: 'door_1',
      label: 'Door',
      category: 'door',
      priority: 3,
      baseWatts: 200,
      requestedOn: true,
    });
    grid.registerConsumer({
      id: 'light_1',
      label: 'Light',
      category: 'light',
      priority: 2,
      baseWatts: 250,
      requestedOn: true,
    });
    grid.registerConsumer({
      id: 'term_1',
      label: 'Terminal',
      category: 'terminal',
      priority: 1,
      baseWatts: 250,
      requestedOn: true,
    });

    // Total requested = 700W > 500W capacity -> terminal (priority 1) must shed first
    const snap = grid.update(1 / 60);
    expect(grid.getConsumer('term_1')?.active).toBe(false);
    expect(grid.getConsumer('light_1')?.active).toBe(true);
    expect(grid.getConsumer('door_1')?.active).toBe(true);
    expect(snap.loadWatts).toBe(450);
    expect(snap.shedCountLastTick).toBe(1);
  });

  it('handles brownout capacity reduction and surge demand spike', () => {
    const grid = new PowerGrid({ initialFuel: 100, baseCapacityWatts: 1000 });
    grid.registerConsumer({
      id: 'term_1',
      label: 'Terminal',
      category: 'terminal',
      priority: 1,
      baseWatts: 400,
      requestedOn: true,
    });
    grid.registerConsumer({
      id: 'light_1',
      label: 'Light',
      category: 'light',
      priority: 2,
      baseWatts: 500,
      requestedOn: true,
    });

    // Normal: 900W <= 1000W
    let snap = grid.update(1 / 60);
    expect(snap.loadWatts).toBe(900);
    expect(grid.getConsumer('term_1')?.active).toBe(true);

    // Brownout reduces capacity to 600W -> terminal (400W) sheds, light (500W) stays
    grid.triggerEvent('brownout', 5);
    snap = grid.update(1 / 60);
    expect(snap.capacityWatts).toBe(600);
    expect(snap.lightDimFactor).toBeLessThan(1);
    expect(grid.getConsumer('term_1')?.active).toBe(false);
    expect(grid.getConsumer('light_1')?.active).toBe(true);
  });

  it('triggers blackout on fuel depletion and blocks activation until refueled', () => {
    const grid = new PowerGrid({
      initialFuel: 1,
      baseCapacityWatts: 1000,
      baseIdleFuelDrain: 0.5,
      fuelBurnPerKw: 1.0,
    });
    grid.registerConsumer({
      id: 'light_1',
      label: 'Light',
      category: 'light',
      priority: 2,
      baseWatts: 500,
      requestedOn: true,
    });

    // 1 second at 1.0 fuel/sec -> fuel hits 0 -> blackout
    const snap = grid.update(1.0);
    expect(snap.isBlackout).toBe(true);
    expect(snap.lightDimFactor).toBe(0);
    expect(grid.getConsumer('light_1')?.active).toBe(false);
    expect(grid.setConsumerRequested('light_1', true)).toBe(false);

    // Refuel restores ability to power consumers
    grid.refuel(25);
    expect(grid.setConsumerRequested('light_1', true)).toBe(true);
    const recovered = grid.update(1 / 60);
    expect(recovered.isBlackout).toBe(false);
    expect(grid.getConsumer('light_1')?.active).toBe(true);
  });

  it('updates level power draw when toggling devices and syncs lights on blackout', () => {
    const level = createPhase1TestLevel();
    const initialLoad = level.powerGrid.getSnapshot().loadWatts;

    // Opening a closed door removes its 60W magnetic lock draw
    toggleDoor(level, 'door_security');
    const afterDoorOpen = level.powerGrid.update(1 / 60).loadWatts;
    expect(afterDoorOpen).toBe(initialLoad - 60);

    // Turning on Storage Room light (+220W) pushes demand over Night 1 capacity (1000W),
    // which sheds the lowest-priority Security Terminal (280W) -> afterDoorOpen + 220 - 280 = 840W
    level.powerGrid.setConsumerRequested('light_storage_room', true);
    const afterLightOn = level.powerGrid.update(1 / 60).loadWatts;
    expect(afterLightOn).toBe(afterDoorOpen + 220 - 280);
    expect(level.powerGrid.getConsumer('terminal_security')?.active).toBe(false);
    expect(level.powerGrid.getConsumer('light_storage_room')?.active).toBe(true);

    // Depleting fuel turns off all room lights in LightStateManager
    level.powerGrid.update(9999);
    syncLightingFromPower(level);
    expect(level.lightState.queryPoint({ x: 0, y: 0.9, z: 0 }).lit).toBe(false);
  });
});
