import * as THREE from 'three';
import type { DoorDef, LevelState } from './levelData';
import { createProceduralTextures } from './proceduralTextures';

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

interface PickupVisual {
  id: string;
  mesh: THREE.Mesh;
  baseY: number;
}

interface KeycardPadVisual {
  door: DoorDef;
  ledMat: THREE.MeshStandardMaterial;
}

export interface BuiltLevel {
  group: THREE.Group;
  interactableMeshes: THREE.Object3D[];
  beamGradientTexture: THREE.Texture;
  update: (dt: number, dimFactor?: number, elapsedTime?: number) => void;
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
  const pickupVisuals: PickupVisual[] = [];
  const keycardPadVisuals: KeycardPadVisual[] = [];
  const interactableMeshes: THREE.Object3D[] = [];

  const textures = createProceduralTextures();

  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.floor,
    normalMap: textures.floorNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: textures.floorRoughness,
    roughness: 0.9,
    metalness: 0.16,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0x151920,
    roughness: 0.95,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.wall,
    normalMap: textures.wallNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.86,
    metalness: 0.1,
  });
  const propMat = new THREE.MeshStandardMaterial({
    map: textures.crate,
    normalMap: textures.crateNormal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.58,
    metalness: 0.34,
  });
  const beamMat = new THREE.MeshStandardMaterial({
    color: 0x4b3f35,
    roughness: 0.7,
    metalness: 0.4,
  });
  const doorMat = new THREE.MeshStandardMaterial({
    color: 0x4f6175,
    roughness: 0.45,
    metalness: 0.5,
  });
  const handleMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.25,
    metalness: 0.85,
  });
  const switchPlateMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.4,
    metalness: 0.5,
  });
  materials.push(
    floorMat,
    ceilingMat,
    wallMat,
    propMat,
    beamMat,
    doorMat,
    handleMat,
    switchPlateMat,
  );

  // Soft cool ambient fill so unlit rooms retain eerie silhouettes instead of pure #000000
  const hemi = new THREE.HemisphereLight(0x283548, 0x090d14, 0.18);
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
    const ventGeo = new THREE.BoxGeometry(0.65, 0.04, 0.65);
    const fixMat = new THREE.MeshStandardMaterial({
      color: room.lightColor,
      emissive: room.lightColor,
      emissiveIntensity: 1.2,
    });
    geometries.push(fixGeo, ventGeo);
    materials.push(fixMat);
    const fixture = new THREE.Mesh(fixGeo, fixMat);
    fixture.position.set(room.lightPosition.x, room.height - 0.04, room.lightPosition.z);
    const vent = new THREE.Mesh(ventGeo, handleMat);
    vent.position.set(room.lightPosition.x + 1.4, room.height - 0.02, room.lightPosition.z - 1.1);
    group.add(fixture, vent);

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

      // Generator exhaust pipe & warning beacon detail
      const pipeGeo = new THREE.CylinderGeometry(0.14, 0.14, 1.5, 10);
      const beaconGeo = new THREE.BoxGeometry(0.24, 0.14, 0.24);
      const beaconMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 1.0,
      });
      geometries.push(pipeGeo, beaconGeo);
      materials.push(beaconMat);

      const pipe = new THREE.Mesh(pipeGeo, handleMat);
      pipe.position.set(box.x + 0.6, box.y + 1.35, box.z - 0.7);
      const beacon = new THREE.Mesh(beaconGeo, beaconMat);
      beacon.position.set(box.x - 0.7, box.y + 0.96, box.z);
      group.add(pipe, beacon);
    }
    group.add(mesh);
  }

  // Security Terminal monitor + keyboard + desk lamp on the security desk
  const termGeo = new THREE.BoxGeometry(0.68, 0.44, 0.14);
  const kbdGeo = new THREE.BoxGeometry(0.54, 0.04, 0.22);
  const lampBaseGeo = new THREE.CylinderGeometry(0.1, 0.12, 0.04, 10);
  const lampStemGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.24, 8);
  const lampHeadGeo = new THREE.ConeGeometry(0.15, 0.18, 12);
  const termMat = new THREE.MeshStandardMaterial({
    map: textures.crtScreen,
    emissiveMap: textures.crtScreen,
    color: 0xffffff,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.1,
    roughness: 0.25,
  });
  const lampShadeMat = new THREE.MeshStandardMaterial({
    color: 0xfde68a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.4,
    roughness: 0.4,
  });
  geometries.push(termGeo, kbdGeo, lampBaseGeo, lampStemGeo, lampHeadGeo);
  materials.push(termMat, lampShadeMat);
  const termMesh = new THREE.Mesh(termGeo, termMat);
  termMesh.position.set(level.terminal.x, level.terminal.y, level.terminal.z);
  termMesh.userData = {
    interactableType: 'terminal',
    terminalId: level.terminal.id,
    label: level.terminal.label,
  };
  const kbdMesh = new THREE.Mesh(kbdGeo, handleMat);
  kbdMesh.position.set(level.terminal.x, level.terminal.y - 0.18, level.terminal.z + 0.24);
  const lampBase = new THREE.Mesh(lampBaseGeo, handleMat);
  lampBase.position.set(level.terminal.x + 0.62, level.terminal.y - 0.18, level.terminal.z);
  const lampStem = new THREE.Mesh(lampStemGeo, handleMat);
  lampStem.position.set(level.terminal.x + 0.62, level.terminal.y - 0.05, level.terminal.z);
  const lampHead = new THREE.Mesh(lampHeadGeo, lampShadeMat);
  lampHead.position.set(level.terminal.x + 0.62, level.terminal.y + 0.1, level.terminal.z);
  group.add(termMesh, kbdMesh, lampBase, lampStem, lampHead);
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

    // Door handle bar
    const handleGeo = new THREE.BoxGeometry(
      door.axis === 'x' ? 0.18 : 0.22,
      0.06,
      door.axis === 'x' ? 0.22 : 0.18,
    );
    geometries.push(handleGeo);
    const handle = new THREE.Mesh(handleGeo, handleMat);
    if (door.axis === 'x') {
      handle.position.set(door.width - 0.22, 1.05, 0);
    } else {
      handle.position.set(0, 1.05, door.width - 0.22);
    }

    pivot.add(mesh, handle);
    group.add(pivot);
    interactableMeshes.push(mesh);

    // Emergency doorway header strip (remains faintly glowing even in blackout)
    const headerStripGeo = new THREE.BoxGeometry(
      door.axis === 'x' ? door.width : 0.16,
      0.06,
      door.axis === 'x' ? 0.16 : door.width,
    );
    const headerStripMat = new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      emissive: 0xef4444,
      emissiveIntensity: 0.35,
    });
    geometries.push(headerStripGeo);
    materials.push(headerStripMat);
    const headerStrip = new THREE.Mesh(headerStripGeo, headerStripMat);
    headerStrip.position.set(door.x, door.height + 0.06, door.z);
    group.add(headerStrip);

    // Keycard reader pad beside locked doors
    if (door.requiredKeycardId) {
      const padGeo = new THREE.BoxGeometry(0.14, 0.22, 0.08);
      const padLedGeo = new THREE.BoxGeometry(0.06, 0.04, 0.09);
      const padLedMat = new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xef4444,
        emissiveIntensity: 1.4,
      });
      geometries.push(padGeo, padLedGeo);
      materials.push(padLedMat);
      const pad = new THREE.Mesh(padGeo, switchPlateMat);
      const padLed = new THREE.Mesh(padLedGeo, padLedMat);
      if (door.axis === 'x') {
        pad.position.set(door.x - door.width / 2 - 0.22, 1.25, door.z + 0.18);
        padLed.position.set(door.x - door.width / 2 - 0.22, 1.31, door.z + 0.18);
      } else {
        pad.position.set(door.x - 0.18, 1.25, door.z - door.width / 2 - 0.22);
        padLed.position.set(door.x - 0.18, 1.31, door.z - door.width / 2 - 0.22);
        pad.rotation.y = Math.PI / 2;
        padLed.rotation.y = Math.PI / 2;
      }
      group.add(pad, padLed);
      keycardPadVisuals.push({ door, ledMat: padLedMat });
    }

    doorVisuals.push({
      door,
      pivot,
      mesh,
      currentAngle: door.isOpen ? Math.PI * 0.48 : 0,
    });
  }

  // Wall Charging Dock in Security Office
  const dockGeo = new THREE.BoxGeometry(0.12, 0.34, 0.28);
  const dockLedGeo = new THREE.BoxGeometry(0.14, 0.06, 0.14);
  const dockLedMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    emissive: 0x334155,
    emissiveIntensity: 0.8,
  });
  geometries.push(dockGeo, dockLedGeo);
  materials.push(dockLedMat);
  const dockMesh = new THREE.Mesh(dockGeo, switchPlateMat);
  dockMesh.position.set(level.chargingDock.x, level.chargingDock.y, level.chargingDock.z);
  dockMesh.userData = {
    interactableType: 'charger',
    chargerId: level.chargingDock.id,
    label: level.chargingDock.label,
  };
  const dockLed = new THREE.Mesh(dockLedGeo, dockLedMat);
  dockLed.position.set(level.chargingDock.x, level.chargingDock.y + 0.08, level.chargingDock.z);
  group.add(dockMesh, dockLed);
  interactableMeshes.push(dockMesh);

  // Incident Memo clipboards
  const memoGeo = new THREE.BoxGeometry(0.24, 0.02, 0.32);
  const memoMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xd97706,
    emissiveIntensity: 0.45,
    roughness: 0.7,
  });
  geometries.push(memoGeo);
  materials.push(memoMat);

  for (const memo of level.memos) {
    const memoMesh = new THREE.Mesh(memoGeo, memoMat);
    memoMesh.position.set(memo.x, memo.y, memo.z);
    memoMesh.rotation.y = 0.25;
    memoMesh.userData = {
      interactableType: 'memo',
      memoId: memo.id,
      label: memo.title,
    };
    group.add(memoMesh);
    interactableMeshes.push(memoMesh);
  }

  // Objective pickups (Fuses, Keycards, Batteries)
  const fuseGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.28, 10);
  const keyGeo = new THREE.BoxGeometry(0.22, 0.03, 0.14);
  const battGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.2, 10);
  const fuseMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 1.4,
    roughness: 0.3,
    metalness: 0.6,
  });
  const keyMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.6,
    roughness: 0.2,
    metalness: 0.8,
  });
  const battMat = new THREE.MeshStandardMaterial({
    color: 0x4ade80,
    emissive: 0x22c55e,
    emissiveIntensity: 1.5,
    roughness: 0.25,
    metalness: 0.7,
  });
  geometries.push(fuseGeo, keyGeo, battGeo);
  materials.push(fuseMat, keyMat, battMat);

  for (const item of level.objectives.items) {
    const geo = item.kind === 'fuse' ? fuseGeo : item.kind === 'battery' ? battGeo : keyGeo;
    const mat = item.kind === 'fuse' ? fuseMat : item.kind === 'battery' ? battMat : keyMat;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(item.x, item.y, item.z);
    if (item.kind === 'fuse') {
      mesh.rotation.z = Math.PI / 2;
    }
    mesh.userData = {
      interactableType: 'pickup',
      itemId: item.id,
      label: item.label,
    };
    group.add(mesh);
    interactableMeshes.push(mesh);
    pickupVisuals.push({ id: item.id, mesh, baseY: item.y });
  }

  // Main Breaker Panel
  const breakerGeo = new THREE.BoxGeometry(0.9, 1.1, 0.18);
  const breakerMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.5,
    metalness: 0.5,
  });
  const breakerLedGeo = new THREE.BoxGeometry(0.24, 0.12, 0.2);
  const breakerLedMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.6,
  });
  geometries.push(breakerGeo, breakerLedGeo);
  materials.push(breakerMat, breakerLedMat);

  const breakerMesh = new THREE.Mesh(breakerGeo, breakerMat);
  breakerMesh.position.set(
    level.objectives.breaker.x,
    level.objectives.breaker.y,
    level.objectives.breaker.z,
  );
  breakerMesh.userData = {
    interactableType: 'breaker',
    label: level.objectives.breaker.label,
  };
  const breakerLed = new THREE.Mesh(breakerLedGeo, breakerLedMat);
  breakerLed.position.set(
    level.objectives.breaker.x,
    level.objectives.breaker.y + 0.35,
    level.objectives.breaker.z,
  );
  group.add(breakerMesh, breakerLed);
  interactableMeshes.push(breakerMesh);

  // Facility Exit Airlock
  const exitGeo = new THREE.BoxGeometry(1.8, 2.5, 0.18);
  const exitMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.4,
    metalness: 0.65,
  });
  const exitLedGeo = new THREE.BoxGeometry(0.9, 0.16, 0.22);
  const exitLedMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.8,
  });
  geometries.push(exitGeo, exitLedGeo);
  materials.push(exitMat, exitLedMat);

  const exitMesh = new THREE.Mesh(exitGeo, exitMat);
  exitMesh.position.set(level.objectives.exit.x, level.objectives.exit.y, level.objectives.exit.z);
  exitMesh.userData = {
    interactableType: 'exit',
    label: level.objectives.exit.label,
  };
  const exitLed = new THREE.Mesh(exitLedGeo, exitLedMat);
  exitLed.position.set(
    level.objectives.exit.x,
    level.objectives.exit.y + 1.1,
    level.objectives.exit.z,
  );
  group.add(exitMesh, exitLed);
  interactableMeshes.push(exitMesh);

  const roomLights = level.lightState.getRoomLights();

  return {
    group,
    interactableMeshes,
    beamGradientTexture: textures.beamGradient,
    update: (dt: number, dimFactor = 1.0, elapsedTime = 0) => {
      for (const dv of doorVisuals) {
        const targetAngle = dv.door.isOpen ? Math.PI * 0.48 : 0;
        dv.currentAngle += (targetAngle - dv.currentAngle) * Math.min(1, dt * 10);
        dv.pivot.rotation.y = dv.currentAngle;
      }

      for (const kp of keycardPadVisuals) {
        const unlocked = !kp.door.locked;
        kp.ledMat.color.setHex(unlocked ? 0x4ade80 : 0xef4444);
        kp.ledMat.emissive.setHex(unlocked ? 0x4ade80 : 0xef4444);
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

      const dockActive = level.powerGrid.getConsumer(level.chargingDock.id)?.active ?? false;
      dockLedMat.color.setHex(dockActive ? 0x4ade80 : 0x64748b);
      dockLedMat.emissive.setHex(dockActive ? 0x22c55e : 0x334155);
      dockLedMat.emissiveIntensity = dockActive ? 1.8 : 0.4;

      for (const pv of pickupVisuals) {
        const item = level.objectives.items.find((i) => i.id === pv.id);
        const visible = item ? !item.collected : false;
        pv.mesh.visible = visible;
        if (visible) {
          pv.mesh.rotation.y = elapsedTime * 1.8;
          pv.mesh.position.y = pv.baseY + Math.sin(elapsedTime * 3.0) * 0.05;
        }
      }

      const restored = level.objectives.isBreakerRestored();
      breakerLedMat.color.setHex(restored ? 0x4ade80 : 0xf59e0b);
      breakerLedMat.emissive.setHex(restored ? 0x4ade80 : 0xf59e0b);
      exitLedMat.color.setHex(restored ? 0x4ade80 : 0xef4444);
      exitLedMat.emissive.setHex(restored ? 0x4ade80 : 0xef4444);
    },
    dispose: () => {
      textures.dispose();
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
    },
  };
}
