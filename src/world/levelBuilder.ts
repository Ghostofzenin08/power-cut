import * as THREE from 'three';
import type { DoorDef, LevelState } from './levelData';

interface DoorVisual {
  door: DoorDef;
  pivot: THREE.Group;
  mesh: THREE.Mesh;
  currentAngle: number;
}

interface RoomLightVisual {
  roomId: string;
  pointLight: THREE.PointLight;
  fixtureMat: THREE.MeshStandardMaterial;
  ledMat: THREE.MeshStandardMaterial;
}

export interface BuiltLevel {
  group: THREE.Group;
  interactableMeshes: THREE.Object3D[];
  update: (dt: number, dimFactor?: number) => void;
  dispose: () => void;
}

/**
 * Builds Three.js meshes, switches, and lights from a pure LevelState definition.
 */
export function buildLevelScene(level: LevelState): BuiltLevel {
  const group = new THREE.Group();
  group.name = 'FacilityLevel';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const doorVisuals: DoorVisual[] = [];
  const roomLightVisuals: RoomLightVisual[] = [];
  const interactableMeshes: THREE.Object3D[] = [];

  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x1a1f26,
    roughness: 0.88,
    metalness: 0.12,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0x151920,
    roughness: 0.95,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x2a313d,
    roughness: 0.88,
    metalness: 0.08,
  });
  const propMat = new THREE.MeshStandardMaterial({
    color: 0x3f4959,
    roughness: 0.6,
    metalness: 0.3,
  });
  const beamMat = new THREE.MeshStandardMaterial({
    color: 0x4b3f35,
    roughness: 0.7,
    metalness: 0.4,
  });
  const doorMat = new THREE.MeshStandardMaterial({
    color: 0x4f6175,
    roughness: 0.5,
    metalness: 0.45,
  });
  const switchPlateMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.4,
    metalness: 0.5,
  });
  materials.push(floorMat, ceilingMat, wallMat, propMat, beamMat, doorMat, switchPlateMat);

  // Very dim ambient fill so unlit rooms are dark and atmospheric
  const hemi = new THREE.HemisphereLight(0x1e293b, 0x05070a, 0.1);
  group.add(hemi);

  const ledMatByRoom = new Map<string, THREE.MeshStandardMaterial>();
  const switchGeo = new THREE.BoxGeometry(0.16, 0.24, 0.06);
  const ledGeo = new THREE.BoxGeometry(0.06, 0.04, 0.07);
  geometries.push(switchGeo, ledGeo);

  for (const sw of level.lightSwitches) {
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x4ade80,
      emissiveIntensity: 1.5,
    });
    materials.push(ledMat);
    ledMatByRoom.set(sw.roomId, ledMat);

    const switchGroup = new THREE.Group();
    switchGroup.position.set(sw.x, sw.y, sw.z);
    if (sw.facing === 'east' || sw.facing === 'west') {
      switchGroup.rotation.y = Math.PI / 2;
    }

    const plate = new THREE.Mesh(switchGeo, switchPlateMat);
    plate.userData = {
      interactableType: 'switch',
      switchId: sw.id,
      roomId: sw.roomId,
      label: sw.label,
    };
    switchGroup.add(plate);
    interactableMeshes.push(plate);

    const led = new THREE.Mesh(ledGeo, ledMat);
    led.position.set(0, 0.05, 0);
    switchGroup.add(led);

    group.add(switchGroup);
  }

  level.rooms.forEach((room, idx) => {
    const w = room.maxX - room.minX;
    const d = room.maxZ - room.minZ;
    const cx = (room.minX + room.maxX) / 2;
    const cz = (room.minZ + room.maxZ) / 2;

    const floorGeo = new THREE.PlaneGeometry(w, d);
    geometries.push(floorGeo);
    const floor = new THREE.Mesh(floorGeo, floorMat);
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

    const fixGeo = new THREE.BoxGeometry(0.9, 0.06, 0.28);
    const fixMat = new THREE.MeshStandardMaterial({
      color: room.lightColor,
      emissive: room.lightColor,
      emissiveIntensity: 1.2,
    });
    geometries.push(fixGeo);
    materials.push(fixMat);
    const fixture = new THREE.Mesh(fixGeo, fixMat);
    fixture.position.set(room.lightPosition.x, room.height - 0.04, room.lightPosition.z);
    group.add(fixture);

    const pointLight = new THREE.PointLight(room.lightColor, 13, 13, 1.8);
    pointLight.position.set(room.lightPosition.x, room.lightPosition.y, room.lightPosition.z);
    // Strict shadow budget: only room 0 casts shadows (leaving room for the flashlight SpotLight)
    if (idx === 0) {
      pointLight.castShadow = true;
      pointLight.shadow.mapSize.set(512, 512);
      pointLight.shadow.bias = -0.002;
    }
    group.add(pointLight);

    const ledMat = ledMatByRoom.get(room.id) ?? fixMat;
    roomLightVisuals.push({
      roomId: room.id,
      pointLight,
      fixtureMat: fixMat,
      ledMat,
    });
  });

  for (const box of level.boxes) {
    const geo = new THREE.BoxGeometry(box.width, box.height, box.depth);
    geometries.push(geo);
    const mat = box.kind === 'wall' ? wallMat : box.kind === 'beam' ? beamMat : propMat;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(box.x, box.y, box.z);
    mesh.castShadow = box.kind !== 'wall';
    mesh.receiveShadow = true;
    mesh.name = box.id;
    if (box.id === 'prop_generator_unit') {
      mesh.userData = { interactableType: 'generator', label: 'Emergency Generator' };
      interactableMeshes.push(mesh);
    }
    group.add(mesh);
  }

  // Security Terminal monitor on the security desk
  const termGeo = new THREE.BoxGeometry(0.65, 0.42, 0.14);
  const termMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.9,
    roughness: 0.3,
  });
  geometries.push(termGeo);
  materials.push(termMat);
  const termMesh = new THREE.Mesh(termGeo, termMat);
  termMesh.position.set(level.terminal.x, level.terminal.y, level.terminal.z);
  termMesh.userData = {
    interactableType: 'terminal',
    terminalId: level.terminal.id,
    label: level.terminal.label,
  };
  group.add(termMesh);
  interactableMeshes.push(termMesh);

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

    pivot.add(mesh);
    group.add(pivot);
    interactableMeshes.push(mesh);

    doorVisuals.push({
      door,
      pivot,
      mesh,
      currentAngle: door.isOpen ? Math.PI * 0.48 : 0,
    });
  }

  const roomLights = level.lightState.getRoomLights();

  return {
    group,
    interactableMeshes,
    update: (dt: number, dimFactor = 1.0) => {
      for (const dv of doorVisuals) {
        const targetAngle = dv.door.isOpen ? Math.PI * 0.48 : 0;
        dv.currentAngle += (targetAngle - dv.currentAngle) * Math.min(1, dt * 10);
        dv.pivot.rotation.y = dv.currentAngle;
      }

      for (const rlv of roomLightVisuals) {
        const state = roomLights.find((l) => l.roomId === rlv.roomId);
        const on = (state?.enabled ?? false) && dimFactor > 0;
        rlv.pointLight.intensity = on ? 13 * dimFactor : 0;
        rlv.fixtureMat.emissiveIntensity = on ? 1.2 * dimFactor : 0.05;
        rlv.ledMat.color.setHex(on ? 0x4ade80 : 0xef4444);
        rlv.ledMat.emissive.setHex(on ? 0x4ade80 : 0xef4444);
      }

      const termActive = level.powerGrid.getConsumer(level.terminal.id)?.active ?? false;
      termMat.emissive.setHex(termActive ? 0x38bdf8 : 0x111827);
      termMat.emissiveIntensity = termActive ? 0.9 * dimFactor : 0.05;
    },
    dispose: () => {
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
    },
  };
}
