import type { AABBCollider, Vec3Like } from './collision';
import { LightStateManager, type RoomLightSource } from '../lighting/lightStateManager';
import { PowerGrid } from '../power/powerGrid';
import { NavGrid } from './navGrid';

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
  collider: AABBCollider;
}

export interface TerminalDef {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
}

export interface LevelState {
  rooms: RoomDef[];
  boxes: BoxDef[];
  doors: DoorDef[];
  lightSwitches: LightSwitchDef[];
  terminal: TerminalDef;
  colliders: AABBCollider[];
  navGrid: NavGrid;
  lightState: LightStateManager;
  powerGrid: PowerGrid;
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

/**
 * Builds the Phase 1 multi-room test facility:
 * - Security Office (south, spawn)
 * - Main Corridor (center)
 * - Storage Room (west, includes a low crouch-beam alcove)
 * - Generator Bay (east)
 */
export function createPhase1TestLevel(): LevelState {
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
  ];

  const boxes: BoxDef[] = [];

  // Security Office perimeter (door on north wall z = -4 at x = 0)
  addWallWithDoorway(boxes, 'sec_south', 'x', 4, -4, 4, wallH, wallT);
  addWallWithDoorway(boxes, 'sec_west', 'z', -4, -4, 4, wallH, wallT);
  addWallWithDoorway(boxes, 'sec_east', 'z', 4, -4, 4, wallH, wallT);
  addWallWithDoorway(boxes, 'sec_north', 'x', -4, -4, 4, wallH, wallT, 0, 1.6, 2.4);

  // Main Corridor perimeter
  // South wall segments outside Security Office
  addWallWithDoorway(boxes, 'corr_south_w', 'x', -4, -8, -4, wallH, wallT);
  addWallWithDoorway(boxes, 'corr_south_e', 'x', -4, 4, 8, wallH, wallT);
  // North wall of corridor
  addWallWithDoorway(boxes, 'corr_north', 'x', -8, -8, 8, wallH, wallT);
  // West wall of corridor (door at z = -6 to Storage Room)
  addWallWithDoorway(boxes, 'corr_west', 'z', -8, -8, -4, wallH, wallT, -6, 1.6, 2.4);
  // East wall of corridor (door at z = -6 to Generator Bay)
  addWallWithDoorway(boxes, 'corr_east', 'z', 8, -8, -4, wallH, wallT, -6, 1.6, 2.4);

  // Storage Room perimeter (shares x = -8 between z=-8..-4)
  addWallWithDoorway(boxes, 'stor_west', 'z', -14, -10, -2, wallH, wallT);
  addWallWithDoorway(boxes, 'stor_north', 'x', -10, -14, -8, wallH, wallT);
  addWallWithDoorway(boxes, 'stor_south', 'x', -2, -14, -8, wallH, wallT);
  addWallWithDoorway(boxes, 'stor_east_n', 'z', -8, -10, -8, wallH, wallT);
  addWallWithDoorway(boxes, 'stor_east_s', 'z', -8, -4, -2, wallH, wallT);

  // Generator Bay perimeter (shares x = 8 between z=-8..-4)
  addWallWithDoorway(boxes, 'gen_east', 'z', 15, -10, -2, wallH, wallT);
  addWallWithDoorway(boxes, 'gen_north', 'x', -10, 8, 15, wallH, wallT);
  addWallWithDoorway(boxes, 'gen_south', 'x', -2, 8, 15, wallH, wallT);
  addWallWithDoorway(boxes, 'gen_west_n', 'z', 8, -10, -8, wallH, wallT);
  addWallWithDoorway(boxes, 'gen_west_s', 'z', 8, -4, -2, wallH, wallT);

  // Props
  boxes.push(
    // Security desk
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
    // Storage crates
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
    // Low overhead duct/beam in Storage Room (player must crouch to pass underneath!)
    {
      id: 'beam_storage_duct',
      x: -11.0,
      y: 2.35,
      z: -6.0,
      width: 0.8,
      height: 2.1, // bottom at 2.35 - 1.05 = 1.30m (standing 1.80m blocked, crouch 1.15m passes!)
      depth: 5.6,
      kind: 'beam',
    },
    // Generator unit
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
    // Corridor pillar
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
  );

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
      collider: makeDoorCollider('door_generator', 8, -6, 'z', 1.6, 2.4, 0.14, false),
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
  ];

  const lightState = new LightStateManager();
  const powerGrid = new PowerGrid({
    maxFuel: 100,
    initialFuel: 100,
    baseCapacityWatts: 900,
    baseIdleFuelDrain: 0.12,
    fuelBurnPerKw: 1.15,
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
  powerGrid.update(0);

  const navGrid = new NavGrid({
    minX: -14.5,
    maxX: 15.5,
    minZ: -10.5,
    maxZ: 4.5,
    cellSize: 0.5,
  });
  navGrid.bakeFromColliders(colliders, 0.3);

  return {
    rooms,
    boxes,
    doors,
    lightSwitches,
    terminal,
    colliders,
    navGrid,
    lightState,
    powerGrid,
    spawn: { x: 0, z: 2.2, yaw: 0 },
  };
}

/**
 * Toggles a door open/closed and updates its collider, NavGrid walkability, light occluders, and power draw.
 */
export function toggleDoor(level: LevelState, doorId: string): DoorDef | null {
  const door = level.doors.find((d) => d.id === doorId);
  if (!door) return null;
  door.isOpen = !door.isOpen;
  door.collider.active = !door.isOpen;
  level.powerGrid.setConsumerRequested(door.id, !door.isOpen);
  level.navGrid.bakeFromColliders(level.colliders, 0.3);
  level.lightState.updateOccluders(level.colliders);
  return door;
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
