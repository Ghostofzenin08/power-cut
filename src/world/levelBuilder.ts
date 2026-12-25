import * as THREE from 'three';
import { selectShadowRooms } from '../lighting/shadowPool';
import { WetFloorReflector, type WetFloorZoneDef } from '../lighting/wetFloorReflector';
import type { PowerSnapshot } from '../power/powerGrid';
import { buildArchitecturalKit } from './architecturalKit';
import type { Vec3Like } from './collision';
import type { BoxDef, DoorDef, LevelState } from './levelData';
import { LiveCrtTexture, type LiveCrtRoomStatus } from './liveCrtTexture';
import {
  applyBoxWorldUvs,
  computeWorldUvRepeat,
  createProceduralTextures,
  type RoomBiomeId,
} from './proceduralTextures';

interface DoorVisual {
  door: DoorDef;
  pivot: THREE.Group;
  mesh: THREE.Mesh;
  currentAngle: number;
  baseX: number;
  baseZ: number;
}

interface RoomLightVisual {
  roomId: string;
  position: Vec3Like;
  pointLight: THREE.PointLight;
  fixtureMat: THREE.MeshStandardMaterial;
  ledMat: THREE.MeshStandardMaterial;
  toggleLever: THREE.Mesh | null;
}

interface PickupVisual {
  id: string;
  group: THREE.Group;
  baseY: number;
}

interface KeycardPadVisual {
  door: DoorDef;
  ledMat: THREE.MeshStandardMaterial;
}

export interface LevelUpdateContext {
  viewerPos?: Vec3Like;
  maxRoomShadowLights?: number;
  powerSnapshot?: PowerSnapshot;
  isBlackout?: boolean;
  onShadowConfigChanged?: () => void;
  doorPoundShake?: ReadonlyMap<string, number>;
  roomLightFlickerRoomId?: string | null;
}

export interface BuiltLevel {
  group: THREE.Group;
  interactableMeshes: THREE.Object3D[];
  beamGradientTexture: THREE.Texture;
  crateMaterial: THREE.MeshStandardMaterial;
  wetReflector: WetFloorReflector;
  update: (
    dt: number,
    dimFactor?: number,
    elapsedTime?: number,
    context?: LevelUpdateContext,
  ) => void;
  dispose: () => void;
}

const ROOM_CODES: Record<string, string> = {
  security_office: 'SEC',
  main_corridor: 'COR',
  storage_room: 'STO',
  generator_bay: 'GEN',
  research_lab: 'LAB',
};

function resolveWallBiome(box: BoxDef): RoomBiomeId {
  if (box.id.startsWith('sec_')) return 'security_office';
  if (box.id.startsWith('stor_')) return 'storage_room';
  if (box.id.startsWith('gen_')) return 'generator_bay';
  if (box.id.startsWith('lab_')) return 'research_lab';
  return 'main_corridor';
}

/**
 * Builds high-detail Three.js facility geometry, per-biome PBR materials,
 * Security Office observation window, live CRT terminal, dynamic shadow-pooled lighting,
 * modular architectural kit, and detailed 3D pickups from pure LevelState.
 */
export function buildLevelScene(level: LevelState, maxAnisotropy = 8): BuiltLevel {
  const group = new THREE.Group();
  group.name = 'FacilityLevel';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const doorVisuals: DoorVisual[] = [];
  const roomLightVisuals: RoomLightVisual[] = [];
  const pickupVisuals: PickupVisual[] = [];
  const keycardPadVisuals: KeycardPadVisual[] = [];
  const interactableMeshes: THREE.Object3D[] = [];

  const textures = createProceduralTextures(maxAnisotropy);
  const liveCrt = new LiveCrtTexture(512);

  // Per-biome wall & floor PBR materials
  const wallMatByBiome = new Map<RoomBiomeId, THREE.MeshStandardMaterial>();
  const floorMatByBiome = new Map<RoomBiomeId, THREE.MeshStandardMaterial>();

  const biomeIds: readonly RoomBiomeId[] = [
    'security_office',
    'main_corridor',
    'storage_room',
    'generator_bay',
    'research_lab',
  ];

  for (const bId of biomeIds) {
    const pack = textures.biomes[bId];
    const wallMetal =
      bId === 'security_office' ? 0.38 : bId === 'storage_room' || bId === 'generator_bay' ? 0.45 : 0.14;
    const floorMetal = bId === 'generator_bay' ? 0.58 : bId === 'main_corridor' ? 0.22 : 0.18;

    const wMat = new THREE.MeshStandardMaterial({
      map: pack.wallMap,
      normalMap: pack.wallNormal,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: pack.wallRoughness,
      roughness: 0.92,
      metalness: wallMetal,
    });
    const fMat = new THREE.MeshStandardMaterial({
      map: pack.floorMap,
      normalMap: pack.floorNormal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: pack.floorRoughness,
      roughness: 0.96,
      metalness: floorMetal,
    });
    wallMatByBiome.set(bId, wMat);
    floorMatByBiome.set(bId, fMat);
    materials.push(wMat, fMat);
  }

  const ceilingMat = new THREE.MeshStandardMaterial({
    map: textures.ceiling,
    normalMap: textures.ceilingNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.92,
    metalness: 0.22,
  });
  const propMat = new THREE.MeshStandardMaterial({
    map: textures.crate,
    normalMap: textures.crateNormal,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: textures.crateRoughness,
    roughness: 0.85,
    metalness: 0.36,
  });
  const beamMat = new THREE.MeshStandardMaterial({
    color: 0x3b3836,
    roughness: 0.6,
    metalness: 0.58,
  });
  const doorMat = new THREE.MeshStandardMaterial({
    map: textures.door,
    normalMap: textures.doorNormal,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: textures.doorRoughness,
    roughness: 0.78,
    metalness: 0.64,
  });
  const handleMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.24,
    metalness: 0.88,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.44,
    metalness: 0.76,
  });
  const deskWoodMat = new THREE.MeshStandardMaterial({
    color: 0x262d38,
    roughness: 0.46,
    metalness: 0.32,
  });
  const labBenchMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.3,
    metalness: 0.78,
  });
  const obsGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x99d6ea,
    transparent: true,
    opacity: 0.22,
    roughness: 0.08,
    metalness: 0.1,
    reflectivity: 0.85,
  });
  const switchPlateMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.36,
    metalness: 0.72,
  });
  const copperMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.3,
    metalness: 0.88,
  });
  materials.push(
    ceilingMat,
    propMat,
    beamMat,
    doorMat,
    handleMat,
    darkMetalMat,
    deskWoodMat,
    labBenchMat,
    obsGlassMat,
    switchPlateMat,
    copperMat,
  );

  // Subtle cool-indigo fill light + IBL provides eerie silhouette readability without brightening darkness
  const hemi = new THREE.HemisphereLight(0x283a54, 0x090c14, 0.22);
  group.add(hemi);

  // Detailed beveled wall light switches with physical toggle levers + HDR bloom LEDs
  const ledMatByRoom = new Map<string, THREE.MeshStandardMaterial>();
  const toggleByRoom = new Map<string, THREE.Mesh>();
  const switchHousingGeo = new THREE.BoxGeometry(0.18, 0.28, 0.06);
  const switchBezelGeo = new THREE.BoxGeometry(0.14, 0.22, 0.075);
  const switchLeverGeo = new THREE.BoxGeometry(0.03, 0.08, 0.06);
  const ledGeo = new THREE.BoxGeometry(0.07, 0.032, 0.085);
  geometries.push(switchHousingGeo, switchBezelGeo, switchLeverGeo, ledGeo);

  for (const sw of level.lightSwitches) {
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x4ade80,
      emissiveIntensity: 2.2,
    });
    materials.push(ledMat);
    ledMatByRoom.set(sw.roomId, ledMat);

    const switchGroup = new THREE.Group();
    switchGroup.position.set(sw.x, sw.y, sw.z);
    if (sw.facing === 'east' || sw.facing === 'west') {
      switchGroup.rotation.y = Math.PI / 2;
    }

    const plate = new THREE.Mesh(switchHousingGeo, switchPlateMat);
    plate.userData = {
      interactableType: 'switch',
      switchId: sw.id,
      roomId: sw.roomId,
      label: sw.label,
    };
    const bezel = new THREE.Mesh(switchBezelGeo, darkMetalMat);
    const lever = new THREE.Mesh(switchLeverGeo, handleMat);
    lever.position.set(0, -0.025, 0.03);
    const led = new THREE.Mesh(ledGeo, ledMat);
    led.position.set(0, 0.075, 0.01);

    switchGroup.add(plate, bezel, lever, led);
    interactableMeshes.push(plate);
    toggleByRoom.set(sw.roomId, lever);
    group.add(switchGroup);
  }

  // Build each room's biome floor, coffered ceiling, batched light housings & batched ceiling vents!
  const fixHousingGeo = new THREE.BoxGeometry(1.18, 0.08, 0.42);
  const fixTubeGeo = new THREE.BoxGeometry(1.04, 0.045, 0.24);
  const ventFrameGeo = new THREE.BoxGeometry(0.76, 0.05, 0.76);
  const ventSlatGeo = new THREE.BoxGeometry(0.66, 0.02, 0.08);
  geometries.push(fixHousingGeo, fixTubeGeo, ventFrameGeo, ventSlatGeo);

  const roomCount = level.rooms.length;
  const fixHousingInst = new THREE.InstancedMesh(fixHousingGeo, darkMetalMat, roomCount);
  const ventFrameInst = new THREE.InstancedMesh(ventFrameGeo, darkMetalMat, roomCount);
  const ventSlatInst = new THREE.InstancedMesh(ventSlatGeo, handleMat, roomCount * 5);
  const batchDummy = new THREE.Object3D();

  level.rooms.forEach((room, rIdx) => {
    const biomeId = (room.id in textures.biomes ? room.id : 'main_corridor') as RoomBiomeId;
    const w = room.maxX - room.minX;
    const d = room.maxZ - room.minZ;
    const cx = (room.minX + room.maxX) / 2;
    const cz = (room.minZ + room.maxZ) / 2;

    const floorGeo = new THREE.PlaneGeometry(w, d);
    const repX = computeWorldUvRepeat(w, 2.5);
    const repZ = computeWorldUvRepeat(d, 2.5);
    const uvAttr = floorGeo.attributes['uv'];
    if (uvAttr) {
      for (let i = 0; i < uvAttr.count; i++) {
        uvAttr.setXY(i, uvAttr.getX(i) * repX, uvAttr.getY(i) * repZ);
      }
      uvAttr.needsUpdate = true;
    }
    geometries.push(floorGeo);

    const fallbackFloorMat = floorMatByBiome.get('main_corridor') ?? ceilingMat;
    const floor = new THREE.Mesh(floorGeo, floorMatByBiome.get(biomeId) ?? fallbackFloorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cx, 0, cz);
    floor.receiveShadow = true;
    group.add(floor);

    const ceilGeo = new THREE.PlaneGeometry(w, d);
    geometries.push(ceilGeo);
    const ceil = new THREE.Mesh(ceilGeo, ceilingMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(cx, room.height, cz);
    group.add(ceil);

    // Recessed caged fluorescent light housing (batched) + HDR emissive diffuser tube
    const fixMat = new THREE.MeshStandardMaterial({
      color: room.lightColor,
      emissive: room.lightColor,
      emissiveIntensity: 2.2,
    });
    materials.push(fixMat);

    batchDummy.position.set(room.lightPosition.x, room.height - 0.04, room.lightPosition.z);
    batchDummy.rotation.set(0, 0, 0);
    batchDummy.scale.set(1, 1, 1);
    batchDummy.updateMatrix();
    fixHousingInst.setMatrixAt(rIdx, batchDummy.matrix);

    const fixture = new THREE.Mesh(fixTubeGeo, fixMat);
    fixture.position.set(room.lightPosition.x, room.height - 0.075, room.lightPosition.z);
    group.add(fixture);

    // Batched ceiling vent frame + 5 slats
    const vx = room.lightPosition.x + 1.4;
    const vy = room.height - 0.025;
    const vz = room.lightPosition.z - 1.1;
    batchDummy.position.set(vx, vy, vz);
    batchDummy.rotation.set(0, 0, 0);
    batchDummy.updateMatrix();
    ventFrameInst.setMatrixAt(rIdx, batchDummy.matrix);

    for (let s = -2; s <= 2; s++) {
      batchDummy.position.set(vx, vy - 0.02, vz + s * 0.12);
      batchDummy.rotation.set(0.35, 0, 0);
      batchDummy.updateMatrix();
      ventSlatInst.setMatrixAt(rIdx * 5 + (s + 2), batchDummy.matrix);
    }

    const pointLight = new THREE.PointLight(room.lightColor, 16, 14.5, 1.75);
    pointLight.position.set(room.lightPosition.x, room.lightPosition.y - 0.15, room.lightPosition.z);
    pointLight.shadow.mapSize.set(512, 512);
    pointLight.shadow.bias = -0.002;
    pointLight.castShadow = room.id === 'security_office';
    group.add(pointLight);

    const ledMat = ledMatByRoom.get(room.id) ?? fixMat;
    roomLightVisuals.push({
      roomId: room.id,
      position: room.lightPosition,
      pointLight,
      fixtureMat: fixMat,
      ledMat,
      toggleLever: toggleByRoom.get(room.id) ?? null,
    });
  });
  group.add(fixHousingInst, ventFrameInst, ventSlatInst);

  // Build walls (with world-scaled UVs & Security Office Armored Observation Window) + Props
  for (const box of level.boxes) {
    // Special visual treatment: Reinforced Wired-Glass Observation Window between Security Office & Main Corridor!
    if (box.id === 'sec_north_segA') {
      const biomeMat = wallMatByBiome.get('security_office') ?? darkMetalMat;
      // Lower armored sill (0 .. 1.05m)
      const sillH = 1.05;
      const sillGeo = new THREE.BoxGeometry(box.width, sillH, box.depth);
      applyBoxWorldUvs(sillGeo, box.width, sillH, box.depth);
      geometries.push(sillGeo);
      const sillMesh = new THREE.Mesh(sillGeo, biomeMat);
      sillMesh.position.set(box.x, sillH / 2, box.z);
      sillMesh.receiveShadow = true;

      // Upper header wall (2.38 .. 3.4m)
      const topH = box.height - 2.38;
      const topGeo = new THREE.BoxGeometry(box.width, topH, box.depth);
      applyBoxWorldUvs(topGeo, box.width, topH, box.depth);
      geometries.push(topGeo);
      const topMesh = new THREE.Mesh(topGeo, biomeMat);
      topMesh.position.set(box.x, 2.38 + topH / 2, box.z);
      topMesh.receiveShadow = true;

      // Heavy steel window frame & vertical mullions + translucent wired-glass pane
      const winH = 1.33;
      const winCenterY = 1.05 + winH / 2;
      const paneGeo = new THREE.BoxGeometry(box.width - 0.16, winH - 0.08, 0.04);
      const railGeo = new THREE.BoxGeometry(box.width, 0.09, box.depth + 0.06);
      const mullionGeo = new THREE.BoxGeometry(0.09, winH, box.depth + 0.05);
      geometries.push(paneGeo, railGeo, mullionGeo);

      const pane = new THREE.Mesh(paneGeo, obsGlassMat);
      pane.position.set(box.x, winCenterY, box.z);
      const botRail = new THREE.Mesh(railGeo, darkMetalMat);
      botRail.position.set(box.x, 1.07, box.z);
      const topRail = new THREE.Mesh(railGeo, darkMetalMat);
      topRail.position.set(box.x, 2.36, box.z);

      group.add(sillMesh, topMesh, pane, botRail, topRail);
      for (const frac of [-0.46, -0.15, 0.16, 0.46]) {
        const mullion = new THREE.Mesh(mullionGeo, darkMetalMat);
        mullion.position.set(box.x + box.width * frac, winCenterY, box.z);
        group.add(mullion);
      }
      continue;
    }

    const geo = new THREE.BoxGeometry(box.width, box.height, box.depth);
    if (box.kind === 'wall') {
      applyBoxWorldUvs(geo, box.width, box.height, box.depth);
    }
    geometries.push(geo);

    let mat: THREE.Material;
    if (box.kind === 'wall') {
      const bId = resolveWallBiome(box);
      mat = wallMatByBiome.get(bId) ?? wallMatByBiome.get('main_corridor') ?? darkMetalMat;
    } else if (box.kind === 'beam') {
      mat = beamMat;
    } else if (box.id === 'prop_security_desk') {
      mat = deskWoodMat;
    } else if (box.id.startsWith('prop_lab_table')) {
      mat = labBenchMat;
    } else if (box.id === 'prop_generator_unit') {
      mat = darkMetalMat;
    } else {
      mat = propMat;
    }

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(box.x, box.y, box.z);
    mesh.castShadow = box.kind !== 'wall';
    mesh.receiveShadow = true;
    mesh.name = box.id;

    if (box.id === 'prop_generator_unit') {
      mesh.userData = { interactableType: 'generator', label: 'Emergency Generator' };
      interactableMeshes.push(mesh);

      // Twin exhaust stacks + pressure gauge face
      const pipeGeo = new THREE.CylinderGeometry(0.13, 0.15, 1.55, 12);
      const gaugeGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.06, 14);
      const gaugeMat = new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xd97706,
        emissiveIntensity: 1.2,
      });
      geometries.push(pipeGeo, gaugeGeo);
      materials.push(gaugeMat);

      const pipeA = new THREE.Mesh(pipeGeo, handleMat);
      pipeA.position.set(box.x + 0.55, box.y + 1.4, box.z - 0.72);
      const pipeB = new THREE.Mesh(pipeGeo, handleMat);
      pipeB.position.set(box.x + 0.55, box.y + 1.4, box.z + 0.72);
      const gauge = new THREE.Mesh(gaugeGeo, gaugeMat);
      gauge.rotation.z = Math.PI / 2;
      gauge.position.set(box.x - 1.12, box.y + 0.35, box.z + 0.65);
      group.add(pipeA, pipeB, gauge);
    }

    group.add(mesh);
  }

  // Detailed Security Terminal CRT housing + live telemetry screen + keyboard + articulated desk lamp
  const termCaseGeo = new THREE.BoxGeometry(0.76, 0.52, 0.38);
  const termScreenGeo = new THREE.PlaneGeometry(0.64, 0.42);
  const kbdGeo = new THREE.BoxGeometry(0.56, 0.04, 0.22);
  const lampBaseGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.045, 14);
  const lampStemGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.28, 10);
  const lampHeadGeo = new THREE.ConeGeometry(0.14, 0.18, 16, 1, true);
  const lampBulbGeo = new THREE.SphereGeometry(0.055, 10, 10);

  const termScreenMat = new THREE.MeshStandardMaterial({
    map: liveCrt.texture,
    emissiveMap: liveCrt.texture,
    color: 0xffffff,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.55,
    roughness: 0.18,
  });
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xf59e0b,
    emissiveIntensity: 3.0,
  });
  geometries.push(
    termCaseGeo,
    termScreenGeo,
    kbdGeo,
    lampBaseGeo,
    lampStemGeo,
    lampHeadGeo,
    lampBulbGeo,
  );
  materials.push(termScreenMat, lampBulbMat);

  const termCase = new THREE.Mesh(termCaseGeo, darkMetalMat);
  termCase.position.set(level.terminal.x, level.terminal.y + 0.04, level.terminal.z - 0.12);
  termCase.castShadow = true;
  termCase.userData = {
    interactableType: 'terminal',
    terminalId: level.terminal.id,
    label: level.terminal.label,
  };

  const termScreen = new THREE.Mesh(termScreenGeo, termScreenMat);
  termScreen.position.set(level.terminal.x, level.terminal.y + 0.05, level.terminal.z + 0.075);
  termScreen.userData = termCase.userData;

  const kbdMesh = new THREE.Mesh(kbdGeo, darkMetalMat);
  kbdMesh.position.set(level.terminal.x, level.terminal.y - 0.18, level.terminal.z + 0.26);

  const lampBase = new THREE.Mesh(lampBaseGeo, darkMetalMat);
  lampBase.position.set(level.terminal.x + 0.66, level.terminal.y - 0.18, level.terminal.z + 0.02);
  const lampStem = new THREE.Mesh(lampStemGeo, handleMat);
  lampStem.position.set(level.terminal.x + 0.66, level.terminal.y - 0.03, level.terminal.z + 0.02);
  lampStem.rotation.z = 0.15;
  const lampHead = new THREE.Mesh(lampHeadGeo, darkMetalMat);
  lampHead.position.set(level.terminal.x + 0.62, level.terminal.y + 0.12, level.terminal.z + 0.02);
  lampHead.rotation.z = 0.25;
  const lampBulb = new THREE.Mesh(lampBulbGeo, lampBulbMat);
  lampBulb.position.set(level.terminal.x + 0.63, level.terminal.y + 0.07, level.terminal.z + 0.02);

  // Warm localized desk lamp fill (non-shadow, stays within strict shadow cap!)
  const deskLampLight = new THREE.PointLight(0xffb86c, 2.8, 3.8, 2.0);
  deskLampLight.position.set(level.terminal.x + 0.56, level.terminal.y + 0.04, level.terminal.z + 0.15);

  group.add(
    termCase,
    termScreen,
    kbdMesh,
    lampBase,
    lampStem,
    lampHead,
    lampBulb,
    deskLampLight,
  );
  interactableMeshes.push(termCase, termScreen);

  // Armored Hinged Bulkhead Doors with porthole viewports, lever handles & detailed keycard pads
  for (const door of level.doors) {
    const pivot = new THREE.Group();
    const halfW = door.width / 2;
    if (door.axis === 'x') {
      pivot.position.set(door.x - halfW, 0, door.z);
    } else {
      pivot.position.set(door.x, 0, door.z - halfW);
    }

    const w = door.axis === 'x' ? door.width : door.thickness;
    const d = door.axis === 'x' ? door.thickness : door.width;
    const geo = new THREE.BoxGeometry(w, door.height, d);
    geometries.push(geo);

    const mesh = new THREE.Mesh(geo, doorMat);
    if (door.axis === 'x') {
      mesh.position.set(halfW, door.height / 2, 0);
    } else {
      mesh.position.set(0, door.height / 2, halfW);
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { interactableType: 'door', doorId: door.id, label: door.label };

    // Recessed metallic viewport frame on bulkhead door
    const portW = door.axis === 'x' ? 0.44 : door.thickness + 0.03;
    const portD = door.axis === 'x' ? door.thickness + 0.03 : 0.44;
    const portFrameGeo = new THREE.BoxGeometry(portW, 0.34, portD);
    geometries.push(portFrameGeo);
    const portFrame = new THREE.Mesh(portFrameGeo, darkMetalMat);
    if (door.axis === 'x') {
      portFrame.position.set(halfW, 1.65, 0);
    } else {
      portFrame.position.set(0, 1.65, halfW);
    }

    // Industrial lever handle bar
    const handleGeo = new THREE.BoxGeometry(
      door.axis === 'x' ? 0.2 : 0.24,
      0.045,
      door.axis === 'x' ? 0.24 : 0.2,
    );
    geometries.push(handleGeo);
    const handle = new THREE.Mesh(handleGeo, handleMat);
    if (door.axis === 'x') {
      handle.position.set(door.width - 0.22, 1.06, 0);
    } else {
      handle.position.set(0, 1.06, door.width - 0.22);
    }

    pivot.add(mesh, portFrame, handle);
    group.add(pivot);
    interactableMeshes.push(mesh);

    // Emergency doorway header strip (HDR glowing red beacon visible in blackouts)
    const headerStripGeo = new THREE.BoxGeometry(
      door.axis === 'x' ? door.width * 0.85 : 0.18,
      0.055,
      door.axis === 'x' ? 0.18 : door.width * 0.85,
    );
    const headerStripMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 1.5,
    });
    geometries.push(headerStripGeo);
    materials.push(headerStripMat);
    const headerStrip = new THREE.Mesh(headerStripGeo, headerStripMat);
    headerStrip.position.set(door.x, door.height + 0.14, door.z);
    group.add(headerStrip);

    // Detailed multi-piece Keycard Reader Terminal beside locked doors
    if (door.requiredKeycardId) {
      const padGroup = new THREE.Group();
      const padBodyGeo = new THREE.BoxGeometry(0.18, 0.3, 0.08);
      const padSlotGeo = new THREE.BoxGeometry(0.03, 0.18, 0.095);
      const padLedGeo = new THREE.BoxGeometry(0.09, 0.038, 0.095);
      const padLedMat = new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xef4444,
        emissiveIntensity: 2.6,
      });
      geometries.push(padBodyGeo, padSlotGeo, padLedGeo);
      materials.push(padLedMat);

      const padBody = new THREE.Mesh(padBodyGeo, darkMetalMat);
      const padSlot = new THREE.Mesh(padSlotGeo, handleMat);
      padSlot.position.set(0.045, -0.02, 0.01);
      const padLed = new THREE.Mesh(padLedGeo, padLedMat);
      padLed.position.set(-0.01, 0.09, 0.01);
      padGroup.add(padBody, padSlot, padLed);

      if (door.axis === 'x') {
        padGroup.position.set(door.x - door.width / 2 - 0.24, 1.25, door.z + 0.2);
      } else {
        padGroup.position.set(door.x - 0.2, 1.25, door.z - door.width / 2 - 0.24);
        padGroup.rotation.y = Math.PI / 2;
      }
      group.add(padGroup);
      keycardPadVisuals.push({ door, ledMat: padLedMat });
    }

    doorVisuals.push({
      door,
      pivot,
      mesh,
      currentAngle: door.isOpen ? Math.PI * 0.48 : 0,
      baseX: pivot.position.x,
      baseZ: pivot.position.z,
    });
  }

  // Wall Charging Dock in Security Office
  const dockGeo = new THREE.BoxGeometry(0.14, 0.4, 0.32);
  const dockCradleGeo = new THREE.BoxGeometry(0.18, 0.12, 0.22);
  const dockLedGeo = new THREE.BoxGeometry(0.16, 0.05, 0.18);
  const dockLedMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    emissive: 0x334155,
    emissiveIntensity: 1.0,
  });
  geometries.push(dockGeo, dockCradleGeo, dockLedGeo);
  materials.push(dockLedMat);
  const dockMesh = new THREE.Mesh(dockGeo, darkMetalMat);
  dockMesh.position.set(level.chargingDock.x, level.chargingDock.y, level.chargingDock.z);
  dockMesh.userData = {
    interactableType: 'charger',
    chargerId: level.chargingDock.id,
    label: level.chargingDock.label,
  };
  const dockCradle = new THREE.Mesh(dockCradleGeo, copperMat);
  dockCradle.position.set(level.chargingDock.x - 0.04, level.chargingDock.y - 0.08, level.chargingDock.z);
  const dockLed = new THREE.Mesh(dockLedGeo, dockLedMat);
  dockLed.position.set(level.chargingDock.x, level.chargingDock.y + 0.11, level.chargingDock.z);
  group.add(dockMesh, dockCradle, dockLed);
  interactableMeshes.push(dockMesh);

  // Incident Memo clipboards with metallic clip + glowing paper sheen
  const memoBoardGeo = new THREE.BoxGeometry(0.26, 0.018, 0.34);
  const memoPaperGeo = new THREE.BoxGeometry(0.22, 0.022, 0.28);
  const memoClipGeo = new THREE.BoxGeometry(0.1, 0.03, 0.04);
  const memoPaperMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xd97706,
    emissiveIntensity: 0.72,
    roughness: 0.65,
  });
  geometries.push(memoBoardGeo, memoPaperGeo, memoClipGeo);
  materials.push(memoPaperMat);

  for (const memo of level.memos) {
    const mGroup = new THREE.Group();
    mGroup.position.set(memo.x, memo.y, memo.z);
    mGroup.rotation.y = 0.28;
    const board = new THREE.Mesh(memoBoardGeo, darkMetalMat);
    const paper = new THREE.Mesh(memoPaperGeo, memoPaperMat);
    paper.position.y = 0.005;
    const clip = new THREE.Mesh(memoClipGeo, handleMat);
    clip.position.set(0, 0.015, -0.14);
    board.userData = { interactableType: 'memo', memoId: memo.id, label: memo.title };
    paper.userData = board.userData;
    mGroup.add(board, paper, clip);
    group.add(mGroup);
    interactableMeshes.push(board, paper);
  }

  // Detailed 3D Multi-Part Pickups (Glass-filament Power Fuses, Keycards w/ chip, Industrial Batteries)
  const fuseTubeGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.24, 14);
  const fuseCoreGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.2, 10);
  const fuseCapGeo = new THREE.CylinderGeometry(0.076, 0.076, 0.05, 14);
  const keyBodyGeo = new THREE.BoxGeometry(0.24, 0.022, 0.15);
  const keyChipGeo = new THREE.BoxGeometry(0.055, 0.026, 0.045);
  const battBodyGeo = new THREE.CylinderGeometry(0.062, 0.062, 0.21, 14);
  const battTermGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.035, 10);

  const fuseGlassMat = new THREE.MeshStandardMaterial({
    color: 0xfde68a,
    transparent: true,
    opacity: 0.48,
    roughness: 0.12,
    metalness: 0.1,
  });
  const fuseCoreMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 3.2,
  });
  const keyMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 2.5,
    roughness: 0.2,
    metalness: 0.72,
  });
  const battMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x16a34a,
    emissiveIntensity: 2.3,
    roughness: 0.28,
    metalness: 0.68,
  });
  geometries.push(
    fuseTubeGeo,
    fuseCoreGeo,
    fuseCapGeo,
    keyBodyGeo,
    keyChipGeo,
    battBodyGeo,
    battTermGeo,
  );
  materials.push(fuseGlassMat, fuseCoreMat, keyMat, battMat);

  for (const item of level.objectives.items) {
    const pGroup = new THREE.Group();
    pGroup.position.set(item.x, item.y, item.z);

    const interactData = {
      interactableType: 'pickup',
      itemId: item.id,
      label: item.label,
    };

    if (item.kind === 'fuse') {
      const tube = new THREE.Mesh(fuseTubeGeo, fuseGlassMat);
      const core = new THREE.Mesh(fuseCoreGeo, fuseCoreMat);
      const capA = new THREE.Mesh(fuseCapGeo, copperMat);
      capA.position.y = 0.125;
      const capB = new THREE.Mesh(fuseCapGeo, copperMat);
      capB.position.y = -0.125;
      tube.rotation.z = Math.PI / 2;
      core.rotation.z = Math.PI / 2;
      capA.rotation.z = Math.PI / 2;
      capB.rotation.z = Math.PI / 2;
      capA.position.set(0.125, 0, 0);
      capB.position.set(-0.125, 0, 0);
      tube.userData = interactData;
      core.userData = interactData;
      pGroup.add(tube, core, capA, capB);
      interactableMeshes.push(tube, core);
    } else if (item.kind === 'battery') {
      const body = new THREE.Mesh(battBodyGeo, battMat);
      const term = new THREE.Mesh(battTermGeo, copperMat);
      term.position.y = 0.12;
      body.userData = interactData;
      pGroup.add(body, term);
      interactableMeshes.push(body);
    } else {
      const card = new THREE.Mesh(keyBodyGeo, keyMat);
      const chip = new THREE.Mesh(keyChipGeo, copperMat);
      chip.position.set(-0.05, 0.004, 0);
      card.userData = interactData;
      pGroup.add(card, chip);
      interactableMeshes.push(card);
    }

    group.add(pGroup);
    pickupVisuals.push({ id: item.id, group: pGroup, baseY: item.y });
  }

  // Detailed Main Breaker Panel with fuse slots & HDR indicator bar
  const breakerGeo = new THREE.BoxGeometry(0.96, 1.18, 0.22);
  const breakerLedGeo = new THREE.BoxGeometry(0.56, 0.1, 0.25);
  const breakerHandleGeo = new THREE.BoxGeometry(0.12, 0.34, 0.28);
  const breakerLedMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.4,
  });
  geometries.push(breakerGeo, breakerLedGeo, breakerHandleGeo);
  materials.push(breakerLedMat);

  const breakerMesh = new THREE.Mesh(breakerGeo, darkMetalMat);
  breakerMesh.position.set(
    level.objectives.breaker.x,
    level.objectives.breaker.y,
    level.objectives.breaker.z,
  );
  breakerMesh.userData = { interactableType: 'breaker', label: level.objectives.breaker.label };
  const breakerLed = new THREE.Mesh(breakerLedGeo, breakerLedMat);
  breakerLed.position.set(
    level.objectives.breaker.x,
    level.objectives.breaker.y + 0.4,
    level.objectives.breaker.z,
  );
  const breakerThrow = new THREE.Mesh(breakerHandleGeo, copperMat);
  breakerThrow.position.set(
    level.objectives.breaker.x + 0.34,
    level.objectives.breaker.y,
    level.objectives.breaker.z,
  );
  group.add(breakerMesh, breakerLed, breakerThrow);
  interactableMeshes.push(breakerMesh);

  // Heavy Armored Facility Exit Airlock with locking wheel & HDR status marquee
  const exitGeo = new THREE.BoxGeometry(2.0, 2.6, 0.24);
  const exitWheelGeo = new THREE.TorusGeometry(0.28, 0.04, 8, 18);
  const exitLedGeo = new THREE.BoxGeometry(1.15, 0.16, 0.28);
  const exitLedMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 2.6,
  });
  geometries.push(exitGeo, exitWheelGeo, exitLedGeo);
  materials.push(exitLedMat);

  const exitMesh = new THREE.Mesh(exitGeo, doorMat);
  exitMesh.position.set(level.objectives.exit.x, level.objectives.exit.y, level.objectives.exit.z);
  exitMesh.userData = { interactableType: 'exit', label: level.objectives.exit.label };
  const exitWheel = new THREE.Mesh(exitWheelGeo, handleMat);
  exitWheel.position.set(
    level.objectives.exit.x,
    level.objectives.exit.y,
    level.objectives.exit.z + 0.16,
  );
  const exitLed = new THREE.Mesh(exitLedGeo, exitLedMat);
  exitLed.position.set(
    level.objectives.exit.x,
    level.objectives.exit.y + 1.15,
    level.objectives.exit.z,
  );
  group.add(exitMesh, exitWheel, exitLed);
  interactableMeshes.push(exitMesh);

  // Mount Phase 3 Modular Architectural Kit (heavily instanced!)
  const archKit = buildArchitecturalKit(level, textures.decals);
  group.add(archKit.group);
  interactableMeshes.push(...archKit.lockerInteractables);

  // Mount v3.0 Live Roughness-Masked Wet Floor Planar Reflections over Main Corridor & Generator Bay
  const wetZones: WetFloorZoneDef[] = [];
  const corrRoom = level.rooms.find((r) => r.id === 'main_corridor');
  if (corrRoom) {
    wetZones.push({
      minX: corrRoom.minX,
      maxX: corrRoom.maxX,
      minZ: corrRoom.minZ,
      maxZ: corrRoom.maxZ,
      roughnessMap: textures.biomes.main_corridor.floorRoughness,
      normalMap: textures.biomes.main_corridor.floorNormal,
      tint: 0xdbeafe,
      maxOpacity: 0.78,
    });
  }
  const genRoom = level.rooms.find((r) => r.id === 'generator_bay');
  if (genRoom) {
    wetZones.push({
      minX: genRoom.minX,
      maxX: genRoom.maxX,
      minZ: genRoom.minZ,
      maxZ: genRoom.maxZ,
      roughnessMap: textures.biomes.generator_bay.floorRoughness,
      normalMap: textures.biomes.generator_bay.floorNormal,
      tint: 0xfde68a,
      maxOpacity: 0.65,
    });
  }
  const initW = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const initH = typeof window !== 'undefined' ? window.innerHeight : 720;
  const wetReflector = new WetFloorReflector(wetZones, initW, initH);
  group.add(wetReflector.group);

  const roomLights = level.lightState.getRoomLights();
  let lastShadowKey = '';

  return {
    group,
    interactableMeshes,
    beamGradientTexture: textures.beamGradient,
    crateMaterial: propMat,
    wetReflector,
    update: (dt: number, dimFactor = 1.0, elapsedTime = 0, context?: LevelUpdateContext) => {
      for (const dv of doorVisuals) {
        const openFrac =
          dv.door.openFraction !== undefined ? dv.door.openFraction : dv.door.isOpen ? 1.0 : 0.0;
        const targetAngle = openFrac * Math.PI * 0.48;
        dv.currentAngle += (targetAngle - dv.currentAngle) * Math.min(1, dt * 10);
        const shake = context?.doorPoundShake?.get(dv.door.id) ?? 0;
        const rattleAngle = shake > 0 ? Math.sin(elapsedTime * 72) * 0.045 * shake : 0;
        dv.pivot.rotation.y = dv.currentAngle + rattleAngle;
        dv.pivot.position.set(
          dv.baseX + (shake > 0 ? Math.cos(elapsedTime * 65) * 0.014 * shake : 0),
          0,
          dv.baseZ + (shake > 0 ? Math.sin(elapsedTime * 59) * 0.014 * shake : 0),
        );
      }

      for (const kp of keycardPadVisuals) {
        const unlocked = !kp.door.locked;
        kp.ledMat.color.setHex(unlocked ? 0x4ade80 : 0xef4444);
        kp.ledMat.emissive.setHex(unlocked ? 0x4ade80 : 0xef4444);
      }

      // Dynamic Nearest-Room Shadow Pooling
      const viewerPos: Vec3Like = context?.viewerPos ?? {
        x: level.spawn.x,
        y: 0,
        z: level.spawn.z,
      };
      const maxRoomShadows = context?.maxRoomShadowLights ?? 1;
      const shadowCandidates = roomLightVisuals.map((rlv) => {
        const state = roomLights.find((l) => l.roomId === rlv.roomId);
        return {
          roomId: rlv.roomId,
          position: rlv.position,
          enabled: (state?.enabled ?? false) && dimFactor > 0,
        };
      });
      const activeShadows = selectShadowRooms(shadowCandidates, viewerPos, maxRoomShadows);
      const shadowKey = Array.from(activeShadows).sort().join(',');

      const crtRooms: LiveCrtRoomStatus[] = [];

      for (const rlv of roomLightVisuals) {
        const state = roomLights.find((l) => l.roomId === rlv.roomId);
        const baseOn = (state?.enabled ?? false) && dimFactor > 0;
        const isSputtering = context?.roomLightFlickerRoomId === rlv.roomId;
        const sputterMult =
          isSputtering && baseOn
            ? Math.sin(elapsedTime * 46) * Math.sin(elapsedTime * 19) > -0.15
              ? 1.0
              : 0.14
            : 1.0;
        rlv.pointLight.intensity = baseOn ? 16 * dimFactor * sputterMult : 0;
        rlv.pointLight.castShadow = activeShadows.has(rlv.roomId);
        rlv.fixtureMat.emissiveIntensity = baseOn ? 2.2 * dimFactor * sputterMult : 0.05;
        rlv.ledMat.color.setHex(baseOn ? 0x4ade80 : 0xef4444);
        rlv.ledMat.emissive.setHex(baseOn ? 0x4ade80 : 0xef4444);
        if (rlv.toggleLever) {
          rlv.toggleLever.rotation.x = baseOn ? -0.42 : 0.42;
        }
        crtRooms.push({ code: ROOM_CODES[rlv.roomId] ?? 'SEC', lit: baseOn });
      }

      if (shadowKey !== lastShadowKey) {
        lastShadowKey = shadowKey;
        context?.onShadowConfigChanged?.();
      }

      const isBlackout = context?.isBlackout ?? dimFactor <= 0;
      const termActive = level.powerGrid.getConsumer(level.terminal.id)?.active ?? false;
      termScreenMat.emissive.setHex(termActive ? 0x38bdf8 : isBlackout ? 0xef4444 : 0x1e293b);
      termScreenMat.emissiveIntensity = termActive ? 1.55 * dimFactor : isBlackout ? 0.45 : 0.12;
      lampBulbMat.emissiveIntensity = isBlackout ? 0.08 : 2.8 * dimFactor;
      deskLampLight.intensity = isBlackout ? 0 : 2.8 * dimFactor;

      const powerSnap = context?.powerSnapshot ?? level.powerGrid.getSnapshot();
      liveCrt.update(elapsedTime, termActive, powerSnap, crtRooms);

      const dockActive = level.powerGrid.getConsumer(level.chargingDock.id)?.active ?? false;
      dockLedMat.color.setHex(dockActive ? 0x4ade80 : 0x64748b);
      dockLedMat.emissive.setHex(dockActive ? 0x22c55e : 0x334155);
      dockLedMat.emissiveIntensity = dockActive ? 2.6 : 0.45;

      for (const pv of pickupVisuals) {
        const item = level.objectives.items.find((i) => i.id === pv.id);
        const visible = item ? !item.collected : false;
        pv.group.visible = visible;
        if (visible) {
          pv.group.rotation.y = elapsedTime * 1.8;
          pv.group.position.y = pv.baseY + Math.sin(elapsedTime * 3.0) * 0.045;
        }
      }

      const restored = level.objectives.isBreakerRestored();
      breakerLedMat.color.setHex(restored ? 0x4ade80 : 0xf59e0b);
      breakerLedMat.emissive.setHex(restored ? 0x4ade80 : 0xf59e0b);
      breakerThrow.rotation.x = restored ? -0.55 : 0.55;
      exitLedMat.color.setHex(restored ? 0x4ade80 : 0xef4444);
      exitLedMat.emissive.setHex(restored ? 0x4ade80 : 0xef4444);
      if (restored) {
        exitWheel.rotation.z = elapsedTime * 1.2;
      }

      archKit.update(dt, elapsedTime, dimFactor, isBlackout);
    },
    dispose: () => {
      wetReflector.dispose();
      archKit.dispose();
      liveCrt.dispose();
      textures.dispose();
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
    },
  };
}
