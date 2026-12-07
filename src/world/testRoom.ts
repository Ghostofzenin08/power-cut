import * as THREE from 'three';

export interface TestRoomHandle {
  group: THREE.Group;
  update: (elapsedTime: number) => void;
  dispose: () => void;
}

/**
 * Procedural Phase 0 test room:
 * 12m x 12m industrial room with floor, 4 walls, ceiling, central console prop, and overhead light.
 */
export function createTestRoom(): TestRoomHandle {
  const group = new THREE.Group();
  group.name = 'Phase0TestRoom';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x1c2128,
    roughness: 0.85,
    metalness: 0.15,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x262c36,
    roughness: 0.9,
    metalness: 0.08,
  });
  const propMat = new THREE.MeshStandardMaterial({
    color: 0x3b4454,
    roughness: 0.55,
    metalness: 0.35,
  });
  const fixtureMat = new THREE.MeshStandardMaterial({
    color: 0xffd28a,
    emissive: 0xffb347,
    emissiveIntensity: 1.6,
    roughness: 0.3,
  });
  materials.push(floorMat, wallMat, propMat, fixtureMat);

  const roomSize = 12;
  const roomHeight = 3.6;
  const half = roomSize / 2;

  // Floor
  const floorGeo = new THREE.PlaneGeometry(roomSize, roomSize);
  geometries.push(floorGeo);
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  // Ceiling
  const ceilingGeo = new THREE.PlaneGeometry(roomSize, roomSize);
  geometries.push(ceilingGeo);
  const ceiling = new THREE.Mesh(ceilingGeo, wallMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = roomHeight;
  group.add(ceiling);

  // Walls
  const wallGeo = new THREE.BoxGeometry(roomSize, roomHeight, 0.3);
  geometries.push(wallGeo);

  const northWall = new THREE.Mesh(wallGeo, wallMat);
  northWall.position.set(0, roomHeight / 2, -half);
  northWall.receiveShadow = true;
  group.add(northWall);

  const southWall = new THREE.Mesh(wallGeo, wallMat);
  southWall.position.set(0, roomHeight / 2, half);
  southWall.receiveShadow = true;
  group.add(southWall);

  const sideWallGeo = new THREE.BoxGeometry(0.3, roomHeight, roomSize);
  geometries.push(sideWallGeo);

  const westWall = new THREE.Mesh(sideWallGeo, wallMat);
  westWall.position.set(-half, roomHeight / 2, 0);
  westWall.receiveShadow = true;
  group.add(westWall);

  const eastWall = new THREE.Mesh(sideWallGeo, wallMat);
  eastWall.position.set(half, roomHeight / 2, 0);
  eastWall.receiveShadow = true;
  group.add(eastWall);

  // Central test crate / console
  const crateGeo = new THREE.BoxGeometry(1.4, 1.1, 1.4);
  geometries.push(crateGeo);
  const crate = new THREE.Mesh(crateGeo, propMat);
  crate.position.set(0, 0.55, -2.5);
  crate.castShadow = true;
  crate.receiveShadow = true;
  group.add(crate);

  // Corner pillar
  const pillarGeo = new THREE.BoxGeometry(0.8, roomHeight, 0.8);
  geometries.push(pillarGeo);
  const pillar = new THREE.Mesh(pillarGeo, propMat);
  pillar.position.set(-3.2, roomHeight / 2, -3.2);
  pillar.castShadow = true;
  pillar.receiveShadow = true;
  group.add(pillar);

  // Overhead fixture mesh
  const fixtureGeo = new THREE.BoxGeometry(1.2, 0.08, 0.35);
  geometries.push(fixtureGeo);
  const fixture = new THREE.Mesh(fixtureGeo, fixtureMat);
  fixture.position.set(0, roomHeight - 0.06, -1.5);
  group.add(fixture);

  // Ambient + single shadow-casting overhead point light
  const hemiLight = new THREE.HemisphereLight(0x2a3548, 0x0c0e14, 0.45);
  group.add(hemiLight);

  const overheadLight = new THREE.PointLight(0xffcf87, 14, 16, 1.8);
  overheadLight.position.set(0, roomHeight - 0.25, -1.5);
  overheadLight.castShadow = true;
  overheadLight.shadow.mapSize.set(512, 512);
  overheadLight.shadow.bias = -0.002;
  group.add(overheadLight);

  return {
    group,
    update: (elapsedTime: number) => {
      // Subtle atmospheric hum/pulse on the test room light
      const pulse = 13.5 + Math.sin(elapsedTime * 2.5) * 0.5;
      overheadLight.intensity = pulse;
    },
    dispose: () => {
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
    },
  };
}
