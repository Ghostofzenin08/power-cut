import * as THREE from 'three';
import type { DoorDef, LevelState } from './levelData';

interface DoorVisual {
  door: DoorDef;
  pivot: THREE.Group;
  mesh: THREE.Mesh;
  currentAngle: number;
}

export interface BuiltLevel {
  group: THREE.Group;
  interactableMeshes: THREE.Object3D[];
  update: (dt: number) => void;
  dispose: () => void;
}

/**
 * Builds Three.js meshes and lights from a pure LevelState definition.
 */
export function buildLevelScene(level: LevelState): BuiltLevel {
  const group = new THREE.Group();
  group.name = 'FacilityLevel';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const doorVisuals: DoorVisual[] = [];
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
  materials.push(floorMat, ceilingMat, wallMat, propMat, beamMat, doorMat);

  // Room floors, ceilings, and non-shadow room fill lights (capped shadow budget!)
  const hemi = new THREE.HemisphereLight(0x283344, 0x0b0e13, 0.38);
  group.add(hemi);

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

    // Light fixture visual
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

    const pointLight = new THREE.PointLight(room.lightColor, 12, 14, 1.8);
    pointLight.position.set(room.lightPosition.x, room.lightPosition.y, room.lightPosition.z);
    // Keep shadow-casting lights strictly capped (only first 2 rooms cast shadows in Phase 1)
    if (idx < 2) {
      pointLight.castShadow = true;
      pointLight.shadow.mapSize.set(512, 512);
      pointLight.shadow.bias = -0.002;
    }
    group.add(pointLight);
  });

  // Walls, props, and beams
  for (const box of level.boxes) {
    const geo = new THREE.BoxGeometry(box.width, box.height, box.depth);
    geometries.push(geo);
    const mat = box.kind === 'wall' ? wallMat : box.kind === 'beam' ? beamMat : propMat;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(box.x, box.y, box.z);
    mesh.castShadow = box.kind !== 'wall';
    mesh.receiveShadow = true;
    mesh.name = box.id;
    group.add(mesh);
  }

  // Hinged interactive doors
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

  return {
    group,
    interactableMeshes,
    update: (dt: number) => {
      for (const dv of doorVisuals) {
        const targetAngle = dv.door.isOpen ? Math.PI * 0.48 : 0;
        dv.currentAngle += (targetAngle - dv.currentAngle) * Math.min(1, dt * 10);
        dv.pivot.rotation.y = dv.currentAngle;
      }
    },
    dispose: () => {
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
    },
  };
}
