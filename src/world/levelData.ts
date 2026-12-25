import { SeededRandom } from '../core/prng';
import type { AABBCollider, Vec3Like } from './collision';
import { LightStateManager, type RoomLightSource } from '../lighting/lightStateManager';
import { PowerGrid } from '../power/powerGrid';
import { createMemosForNight, type IncidentMemoDef } from './loreLogs';
import { NavGrid } from './navGrid';
import {
  getNightConfig,
  ObjectiveManager,
  type NightConfig,
  type PickupItemDef,
} from './objectives';

export interface LightSwitchDef {
  id: string;
  roomId: string;
  label: string;
  x: number;
  y: number;
  z: number;
  /** Normal direction the switch plate faces */
  facing: 'north' | 'south' | 'east' | 'west';
}

export interface RoomDef {
  id: string;
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  lightPosition: Vec3Like;
  lightColor: number;
}

export interface BoxDef {
  id: string;
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  depth: number;
  kind: 'wall' | 'prop' | 'beam';
  blocksLight?: boolean;
}

export interface DoorDef {
  id: string;
  label: string;
  /** Center position of the doorway */
  x: number;
  z: number;
  /** 'x' = wall runs along X axis (doorway faces Z); 'z' = wall runs along Z axis (doorway faces X) */
  axis: 'x' | 'z';
  width: number;
  height: number;
  thickness: number;
  isOpen: boolean;
  /** Visual swing fraction [0..1]: 0=closed, ~0.32=silently cracked peek gap, 1=fully open */
  openFraction?: number;
  /** Optional keycard ID required to unlock/open this door. */
  requiredKeycardId?: string;
  locked?: boolean;
  collider: AABBCollider;
}

export interface TerminalDef {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
}

export interface ChargingDockDef {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
}

export interface EntitySpawns {
  stalker: { x: number; z: number } | null;
  lurker: { x: number; z: number } | null;
  mimic: { x: number; z: number } | null;
  lightEater: { x: number; z: number } | null;
}

export interface LevelState {
  night: NightConfig;
  seed: string | number;
  rooms: RoomDef[];
  boxes: BoxDef[];
  doors: DoorDef[];
  lightSwitches: LightSwitchDef[];
  terminal: TerminalDef;
  chargingDock: ChargingDockDef;
  colliders: AABBCollider[];
  navGrid: NavGrid;
  lightState: LightStateManager;
  powerGrid: PowerGrid;
  objectives: ObjectiveManager;
  memos: IncidentMemoDef[];
  entitySpawns: EntitySpawns;
  spawn: { x: number; z: number; yaw: number };
}

function makeBoxCollider(box: BoxDef): AABBCollider {
  return {
    id: box.id,
    minX: box.x - box.width / 2,
    maxX: box.x + box.width / 2,
    minY: box.y - box.height / 2,
    maxY: box.y + box.height / 2,
    minZ: box.z - box.depth / 2,
    maxZ: box.z + box.depth / 2,
    active: true,
    blocksLight: box.blocksLight ?? box.kind === 'wall',
  };
}

function makeDoorCollider(
  id: string,
  x: number,
  z: number,
  axis: 'x' | 'z',
  width: number,
  height: number,
  thickness: number,
  isOpen: boolean,
): AABBCollider {
  const w = axis === 'x' ? width : thickness;
  const d = axis === 'x' ? thickness : width;
  return {
    id,
    minX: x - w / 2,
    maxX: x + w / 2,
    minY: 0,
    maxY: height,
    minZ: z - d / 2,
    maxZ: z + d / 2,
    active: !isOpen,
    blocksLight: true,
  };
}

/**
 * Helper to add a wall segment with an optional doorway gap.
 */
function addWallWithDoorway(
  boxes: BoxDef[],
  idPrefix: string,
  axis: 'x' | 'z',
  fixedCoord: number,
  start: number,
  end: number,
  height: number,
  thickness: number,
  doorCenter?: number,
  doorWidth = 1.6,
  doorHeight = 2.4,
): void {
  if (doorCenter === undefined) {
    const len = end - start;
    const mid = (start + end) / 2;
    boxes.push({
      id: `${idPrefix}_full`,
      x: axis === 'x' ? mid : fixedCoord,
      y: height / 2,
      z: axis === 'x' ? fixedCoord : mid,
      width: axis === 'x' ? len : thickness,
      height,
      depth: axis === 'x' ? thickness : len,
      kind: 'wall',
      blocksLight: true,
    });
    return;
  }

  const gapStart = doorCenter - doorWidth / 2;
  const gapEnd = doorCenter + doorWidth / 2;

  if (gapStart > start) {
    const len = gapStart - start;
    const mid = (start + gapStart) / 2;
    boxes.push({
      id: `${idPrefix}_segA`,
      x: axis === 'x' ? mid : fixedCoord,
      y: height / 2,
      z: axis === 'x' ? fixedCoord : mid,
      width: axis === 'x' ? len : thickness,
      height,
      depth: axis === 'x' ? thickness : len,
      kind: 'wall',
      blocksLight: true,
    });
  }

  if (end > gapEnd) {
    const len = end - gapEnd;
    const mid = (gapEnd + end) / 2;
    boxes.push({
      id: `${idPrefix}_segB`,
      x: axis === 'x' ? mid : fixedCoord,
      y: height / 2,
      z: axis === 'x' ? fixedCoord : mid,
      width: axis === 'x' ? len : thickness,
      height,
      depth: axis === 'x' ? thickness : len,
      kind: 'wall',
      blocksLight: true,
    });
  }

  // Header lintel above doorway
  const lintelH = height - doorHeight;
  if (lintelH > 0.05) {
    boxes.push({
      id: `${idPrefix}_lintel`,
      x: axis === 'x' ? doorCenter : fixedCoord,
      y: doorHeight + lintelH / 2,
      z: axis === 'x' ? fixedCoord : doorCenter,
      width: axis === 'x' ? doorWidth : thickness,
      height: lintelH,
      depth: axis === 'x' ? thickness : doorWidth,
      kind: 'wall',
      blocksLight: true,
    });
  }
}

export function createPhase1TestLevel(): LevelState {
  return createFacilityLevel(1, 'phase1-default', { lockDoors: false });
}

function shuffleWithRng<T>(items: readonly T[], rng: SeededRandom): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    const tmp = arr[i];
    const swap = arr[j];
    if (tmp !== undefined && swap !== undefined) {
      arr[i] = swap;
      arr[j] = tmp;
    }
  }
  return arr;
}

/**
 * Builds the multi-wing facility layout with hand-authored rooms and seeded item/entity placement.
 */
export function createFacilityLevel(
  nightNumber = 1,
  seed: string | number = 'facility-shift',
  options: { lockDoors?: boolean } = {},
): LevelState {
  const night = getNightConfig(nightNumber);
  const rng = new SeededRandom(`${seed}-night-${night.nightNumber}`);
  const lockDoors = options.lockDoors ?? true;

  const wallH = 3.4;
  const wallT = 0.3;

  const rooms: RoomDef[] = [
    {
      id: 'security_office',
      name: 'Security Office',
      minX: -4,
      maxX: 4,
      minZ: -4,
      maxZ: 4,
      height: wallH,
      lightPosition: { x: 0, y: wallH - 0.25, z: 0 },
      lightColor: 0xffcf87,
    },
    {
      id: 'main_corridor',
      name: 'Main Corridor',
      minX: -8,
      maxX: 8,
      minZ: -8,
      maxZ: -4,
      height: wallH,
      lightPosition: { x: 0, y: wallH - 0.25, z: -6 },
      lightColor: 0xbcd4ff,
    },
    {
      id: 'storage_room',
      name: 'Storage Room',
      minX: -14,
      maxX: -8,
      minZ: -10,
      maxZ: -2,
      height: wallH,
      lightPosition: { x: -11, y: wallH - 0.25, z: -6 },
      lightColor: 0xffc478,
    },
    {
      id: 'generator_bay',
      name: 'Generator Bay',
      minX: 8,
      maxX: 15,
      minZ: -10,
      maxZ: -2,
      height: wallH,
      lightPosition: { x: 11.5, y: wallH - 0.25, z: -6 },
      lightColor: 0xff9b6a,
    },
    {
      id: 'research_lab',
      name: 'Research Lab',
      minX: -6,
      maxX: 6,
      minZ: -16,
      maxZ: -8,
      height: wallH,
      lightPosition: { x: 0, y: wallH - 0.25, z: -12 },
      lightColor: 0xa5f3fc,
    },
  ];

  const boxes: BoxDef[] = [];

  // Security Office perimeter (door on north wall z = -4 at x = 0)
  addWallWithDoorway(boxes, 'sec_south', 'x', 4, -4, 4, wallH, wallT);
  addWallWithDoorway(boxes, 'sec_west', 'z', -4, -4, 4, wallH, wallT);
  addWallWithDoorway(boxes, 'sec_east', 'z', 4, -4, 4, wallH, wallT);
  addWallWithDoorway(boxes, 'sec_north', 'x', -4, -4, 4, wallH, wallT, 0, 1.6, 2.4);

  // Main Corridor perimeter
  addWallWithDoorway(boxes, 'corr_south_w', 'x', -4, -8, -4, wallH, wallT);
  addWallWithDoorway(boxes, 'corr_south_e', 'x', -4, 4, 8, wallH, wallT);
  // North wall of corridor (door at x = 0 to Research Lab)
  addWallWithDoorway(boxes, 'corr_north', 'x', -8, -8, 8, wallH, wallT, 0, 1.6, 2.4);
  // West wall of corridor (door at z = -6 to Storage Room)
  addWallWithDoorway(boxes, 'corr_west', 'z', -8, -8, -4, wallH, wallT, -6, 1.6, 2.4);
  // East wall of corridor (door at z = -6 to Generator Bay)
  addWallWithDoorway(boxes, 'corr_east', 'z', 8, -8, -4, wallH, wallT, -6, 1.6, 2.4);

  // Storage Room perimeter
  addWallWithDoorway(boxes, 'stor_west', 'z', -14, -10, -2, wallH, wallT);
  addWallWithDoorway(boxes, 'stor_north', 'x', -10, -14, -8, wallH, wallT);
  addWallWithDoorway(boxes, 'stor_south', 'x', -2, -14, -8, wallH, wallT);
  addWallWithDoorway(boxes, 'stor_east_n', 'z', -8, -10, -8, wallH, wallT);
  addWallWithDoorway(boxes, 'stor_east_s', 'z', -8, -4, -2, wallH, wallT);

  // Generator Bay perimeter
  addWallWithDoorway(boxes, 'gen_east', 'z', 15, -10, -2, wallH, wallT);
  addWallWithDoorway(boxes, 'gen_north', 'x', -10, 8, 15, wallH, wallT);
  addWallWithDoorway(boxes, 'gen_south', 'x', -2, 8, 15, wallH, wallT);
  addWallWithDoorway(boxes, 'gen_west_n', 'z', 8, -10, -8, wallH, wallT);
  addWallWithDoorway(boxes, 'gen_west_s', 'z', 8, -4, -2, wallH, wallT);

  // Research Lab perimeter (shares z = -8 with corridor)
  addWallWithDoorway(boxes, 'lab_west', 'z', -6, -16, -8, wallH, wallT);
  addWallWithDoorway(boxes, 'lab_east', 'z', 6, -16, -8, wallH, wallT);
  addWallWithDoorway(boxes, 'lab_north', 'x', -16, -6, 6, wallH, wallT);

  // Props
  boxes.push(
    {
      id: 'prop_security_desk',
      x: -2.2,
      y: 0.45,
      z: 1.5,
      width: 2.0,
      height: 0.9,
      depth: 1.0,
      kind: 'prop',
    },
    {
      id: 'prop_storage_crate_1',
      x: -12.2,
      y: 0.6,
      z: -8.5,
      width: 1.2,
      height: 1.2,
      depth: 1.2,
      kind: 'prop',
    },
    {
      id: 'prop_storage_crate_2',
      x: -12.4,
      y: 0.45,
      z: -3.5,
      width: 1.0,
      height: 0.9,
      depth: 1.0,
      kind: 'prop',
    },
    {
      id: 'beam_storage_duct',
      x: -11.0,
      y: 2.35,
      z: -6.0,
      width: 0.8,
      height: 2.1,
      depth: 5.6,
      kind: 'beam',
    },
    {
      id: 'prop_generator_unit',
      x: 12.2,
      y: 0.9,
      z: -6.0,
      width: 2.2,
      height: 1.8,
      depth: 2.6,
      kind: 'prop',
    },
    {
      id: 'prop_corridor_pillar',
      x: 4.5,
      y: wallH / 2,
      z: -6.0,
      width: 0.65,
      height: wallH,
      depth: 0.65,
      kind: 'prop',
    },
    // Research Lab tables (create loopable cover)
    {
      id: 'prop_lab_table_w',
      x: -2.8,
      y: 0.45,
      z: -12.0,
      width: 1.4,
      height: 0.9,
      depth: 3.2,
      kind: 'prop',
    },
    {
      id: 'prop_lab_table_e',
      x: 2.8,
      y: 0.45,
      z: -12.0,
      width: 1.4,
      height: 0.9,
      depth: 3.2,
      kind: 'prop',
    },
  );

  const hasGenKey = night.keycards.some((k) => k.id === 'key_gen');

  // Interactive Doors
  const doors: DoorDef[] = [
    {
      id: 'door_security',
      label: 'Security Door',
      x: 0,
      z: -4,
      axis: 'x',
      width: 1.6,
      height: 2.4,
      thickness: 0.14,
      isOpen: false,
      collider: makeDoorCollider('door_security', 0, -4, 'x', 1.6, 2.4, 0.14, false),
    },
    {
      id: 'door_storage',
      label: 'Storage Door',
      x: -8,
      z: -6,
      axis: 'z',
      width: 1.6,
      height: 2.4,
      thickness: 0.14,
      isOpen: false,
      collider: makeDoorCollider('door_storage', -8, -6, 'z', 1.6, 2.4, 0.14, false),
    },
    {
      id: 'door_generator',
      label: 'Generator Bay Door',
      x: 8,
      z: -6,
      axis: 'z',
      width: 1.6,
      height: 2.4,
      thickness: 0.14,
      isOpen: false,
      requiredKeycardId: lockDoors && hasGenKey ? 'key_gen' : undefined,
      locked: lockDoors && hasGenKey,
      collider: makeDoorCollider('door_generator', 8, -6, 'z', 1.6, 2.4, 0.14, false),
    },
    {
      id: 'door_lab',
      label: 'Research Lab Door',
      x: 0,
      z: -8,
      axis: 'x',
      width: 1.6,
      height: 2.4,
      thickness: 0.14,
      isOpen: false,
      requiredKeycardId: lockDoors ? 'key_lab' : undefined,
      locked: lockDoors,
      collider: makeDoorCollider('door_lab', 0, -8, 'x', 1.6, 2.4, 0.14, false),
    },
  ];

  const colliders: AABBCollider[] = [
    ...boxes.map(makeBoxCollider),
    ...doors.map((d) => d.collider),
  ];

  const lightSwitches: LightSwitchDef[] = [
    {
      id: 'switch_security',
      roomId: 'security_office',
      label: 'Security Office Lights',
      x: 1.25,
      y: 1.35,
      z: -3.82,
      facing: 'south',
    },
    {
      id: 'switch_corridor',
      roomId: 'main_corridor',
      label: 'Corridor Lights',
      x: -1.25,
      y: 1.35,
      z: -4.18,
      facing: 'north',
    },
    {
      id: 'switch_storage',
      roomId: 'storage_room',
      label: 'Storage Room Lights',
      x: -8.18,
      y: 1.35,
      z: -4.8,
      facing: 'west',
    },
    {
      id: 'switch_generator',
      roomId: 'generator_bay',
      label: 'Generator Bay Lights',
      x: 8.18,
      y: 1.35,
      z: -4.8,
      facing: 'east',
    },
    {
      id: 'switch_lab',
      roomId: 'research_lab',
      label: 'Research Lab Lights',
      x: 1.25,
      y: 1.35,
      z: -8.18,
      facing: 'north',
    },
  ];

  const lightState = new LightStateManager();
  const powerGrid = new PowerGrid({
    maxFuel: 100,
    initialFuel: 100,
    baseCapacityWatts: night.generatorCapacityWatts,
    baseIdleFuelDrain: 0.12,
    fuelBurnPerKw: night.fuelBurnPerKw,
  });

  const roomLights: RoomLightSource[] = rooms.map((room) => {
    const startOn = room.id === 'security_office' || room.id === 'main_corridor';
    powerGrid.registerConsumer({
      id: `light_${room.id}`,
      label: `${room.name} Lights`,
      category: 'light',
      priority: 2,
      baseWatts: 220,
      requestedOn: startOn,
    });
    return {
      id: `light_${room.id}`,
      roomId: room.id,
      position: room.lightPosition,
      range: 12,
      enabled: startOn,
      bounds: {
        minX: room.minX,
        maxX: room.maxX,
        minZ: room.minZ,
        maxZ: room.maxZ,
      },
    };
  });
  lightState.setRoomLights(roomLights);
  lightState.updateOccluders(colliders);

  for (const door of doors) {
    powerGrid.registerConsumer({
      id: door.id,
      label: door.label,
      category: 'door',
      priority: 3,
      baseWatts: 60,
      requestedOn: !door.isOpen,
    });
  }

  const terminal: TerminalDef = {
    id: 'terminal_security',
    label: 'Security Terminal',
    x: -2.2,
    y: 1.1,
    z: 1.5,
  };
  powerGrid.registerConsumer({
    id: terminal.id,
    label: terminal.label,
    category: 'terminal',
    priority: 1,
    baseWatts: 280,
    requestedOn: true,
  });

  const chargingDock: ChargingDockDef = {
    id: 'charging_dock',
    label: 'Flashlight Charging Dock',
    x: 3.82,
    y: 1.35,
    z: 0.5,
  };
  powerGrid.registerConsumer({
    id: chargingDock.id,
    label: chargingDock.label,
    category: 'terminal',
    priority: 1,
    baseWatts: 180,
    requestedOn: false,
  });
  powerGrid.update(0);

  // Seeded item placement (guaranteeing keycards never spawn behind the door they unlock!)
  const itemRng = rng.fork('items');
  const items: PickupItemDef[] = [];

  // Lab Keycard candidates: Security Office or Storage Room
  const labKeySpot = itemRng.pick([
    { x: -2.2, y: 0.96, z: 1.2 }, // Security desk
    { x: -12.4, y: 0.96, z: -3.5 }, // Storage crate 2
    { x: -12.2, y: 1.26, z: -8.5 }, // Storage crate 1
  ]);
  items.push({
    id: 'item_key_lab',
    kind: 'keycard',
    keycardId: 'key_lab',
    label: 'Lab Keycard',
    x: labKeySpot.x,
    y: labKeySpot.y,
    z: labKeySpot.z,
    collected: false,
  });

  if (hasGenKey) {
    const genKeySpot = itemRng.pick([
      { x: -2.8, y: 0.96, z: -12.0 }, // Research Lab west table
      { x: 2.8, y: 0.96, z: -12.0 }, // Research Lab east table
    ]);
    items.push({
      id: 'item_key_gen',
      kind: 'keycard',
      keycardId: 'key_gen',
      label: 'Generator Keycard',
      x: genKeySpot.x,
      y: genKeySpot.y,
      z: genKeySpot.z,
      collected: false,
    });
  }

  const fusePool = shuffleWithRng(
    [
      { x: 2.6, y: 0.25, z: -2.5 }, // Security Office corner
      { x: -6.5, y: 0.25, z: -4.8 }, // Main Corridor west
      { x: -13.0, y: 0.25, z: -8.5 }, // Storage Room NW
      { x: -9.5, y: 0.25, z: -3.2 }, // Storage Room SE
      { x: -4.5, y: 0.25, z: -14.5 }, // Research Lab NW
      { x: 4.5, y: 0.25, z: -14.5 }, // Research Lab NE
    ],
    itemRng,
  );
  for (let i = 0; i < night.requiredFuses; i++) {
    const spot = fusePool[i];
    if (!spot) continue;
    items.push({
      id: `item_fuse_${i + 1}`,
      kind: 'fuse',
      label: `Power Fuse #${i + 1}`,
      x: spot.x,
      y: spot.y,
      z: spot.z,
      collected: false,
    });
  }

  // Seed 2 spare Battery Cells (+35% flashlight charge)
  const batterySpots = shuffleWithRng(
    [
      { x: -10.5, y: 0.25, z: -8.6 },
      { x: 5.0, y: 0.25, z: -7.0 },
      { x: 0.0, y: 0.25, z: -12.0 },
    ],
    itemRng,
  );
  for (let i = 0; i < 2; i++) {
    const spot = batterySpots[i];
    if (!spot) continue;
    items.push({
      id: `item_battery_${i + 1}`,
      kind: 'battery',
      label: 'Spare Battery Cell',
      x: spot.x,
      y: spot.y,
      z: spot.z,
      collected: false,
    });
  }

  const breaker = {
    id: 'main_breaker',
    label: 'Main Breaker Panel',
    x: 10.5,
    y: 1.4,
    z: -2.2,
    installedFuses: 0,
    requiredFuses: night.requiredFuses,
  };

  const exit = {
    id: 'exit_airlock',
    label: 'Facility Exit Airlock',
    x: 0,
    y: 1.3,
    z: -15.78,
  };

  const objectives = new ObjectiveManager(night, items, breaker, exit);
  const memos = createMemosForNight(night.nightNumber);

  // Seeded entity spawns
  const entityRng = rng.fork('entities');
  const entitySpawns: EntitySpawns = {
    stalker: night.entities.stalker
      ? entityRng.pick([
          { x: 10.5, z: -8.2 },
          { x: 0, z: -14.0 },
        ])
      : null,
    lurker: night.entities.lurker
      ? entityRng.pick([
          { x: -12.8, z: -3.2 },
          { x: -4.8, z: -9.5 },
        ])
      : null,
    mimic: night.entities.mimic
      ? entityRng.pick([
          { x: -6.2, z: -7.0 },
          { x: 4.2, z: -10.0 },
        ])
      : null,
    lightEater: night.entities.lightEater ? { x: 6.2, z: -7.0 } : null,
  };

  const navGrid = new NavGrid({
    minX: -14.5,
    maxX: 15.5,
    minZ: -16.5,
    maxZ: 4.5,
    cellSize: 0.5,
  });
  navGrid.bakeFromColliders(colliders, 0.3);

  return {
    night,
    seed,
    rooms,
    boxes,
    doors,
    lightSwitches,
    terminal,
    chargingDock,
    colliders,
    navGrid,
    lightState,
    powerGrid,
    objectives,
    memos,
    entitySpawns,
    spawn: { x: 0, z: 2.2, yaw: 0 },
  };
}

/**
 * Toggles a door open/closed (checking keycard lock if applicable)
 * and updates its collider, NavGrid walkability, light occluders, and power draw.
 */
export function toggleDoor(
  level: LevelState,
  doorId: string,
): { door: DoorDef | null; lockedReason?: string; unlockedNow?: boolean } {
  const door = level.doors.find((d) => d.id === doorId);
  if (!door) return { door: null };

  let unlockedNow = false;
  if (door.locked && door.requiredKeycardId) {
    if (!level.objectives.hasKeycard(door.requiredKeycardId)) {
      return { door: null, lockedReason: door.requiredKeycardId };
    }
    door.locked = false;
    unlockedNow = true;
  }

  door.isOpen = !door.isOpen;
  door.openFraction = door.isOpen ? 1.0 : 0.0;
  door.collider.active = !door.isOpen;
  door.collider.blocksLight = !door.isOpen;
  level.powerGrid.setConsumerRequested(door.id, !door.isOpen);
  level.navGrid.bakeFromColliders(level.colliders, 0.3);
  level.lightState.updateOccluders(level.colliders);
  return { door, unlockedNow };
}

/**
 * Amnesia-style silent door peek: cracks a closed unlocked door open to 32% so the player
 * can shine their flashlight through the gap while keeping the physical barrier sealed.
 */
export function peekDoor(
  level: LevelState,
  doorId: string,
): { door: DoorDef | null; peeked: boolean; lockedReason?: string } {
  const door = level.doors.find((d) => d.id === doorId);
  if (!door || door.isOpen) return { door: door ?? null, peeked: false };

  if (door.locked && door.requiredKeycardId) {
    if (!level.objectives.hasKeycard(door.requiredKeycardId)) {
      return { door: null, peeked: false, lockedReason: door.requiredKeycardId };
    }
    door.locked = false;
  }

  const currentlyPeeked = (door.openFraction ?? 0) > 0.1;
  door.openFraction = currentlyPeeked ? 0.0 : 0.32;
  // Physical barrier stays sealed while cracked, but light shines through the peek gap!
  door.collider.active = true;
  door.collider.blocksLight = currentlyPeeked;
  level.lightState.updateOccluders(level.colliders);
  return { door, peeked: !currentlyPeeked };
}

/**
 * Syncs LightStateManager room lights from PowerGrid active consumer states.
 */
export function syncLightingFromPower(level: LevelState): void {
  for (const room of level.rooms) {
    const consumer = level.powerGrid.getConsumer(`light_${room.id}`);
    level.lightState.setRoomLightEnabled(room.id, consumer?.active ?? false);
  }
}
