import * as THREE from 'three';
import type { LevelState } from './levelData';
import type { FacilityDecalTextures } from './proceduralTextures';

export interface ArchitecturalKitHandle {
  group: THREE.Group;
  lockerInteractables: THREE.Object3D[];
  update: (dt: number, elapsedTime: number, dimFactor: number, isBlackout: boolean) => void;
  dispose: () => void;
}

export interface LockerAnchor {
  id: string;
  label: string;
  x: number;
  z: number;
  facingYaw: number;
}

export const FACILITY_LOCKERS: readonly LockerAnchor[] = [
  { id: 'locker_corridor', label: 'Corridor Maintenance Locker', x: -7.45, z: -4.6, facingYaw: 0 },
  {
    id: 'locker_storage',
    label: 'Storage Locker',
    x: -13.45,
    z: -6.0,
    facingYaw: Math.PI / 2,
  },
  { id: 'locker_lab', label: 'Lab Containment Locker', x: 5.45, z: -14.4, facingYaw: -Math.PI / 2 },
];

/**
 * Heavily batched InstancedMesh architectural kit:
 * renders structural pilasters, overhead conduits, armored bulkhead doorframes,
 * server racks with 32 blinking LEDs, spinning Generator flywheel & warning beacon,
 * Lab bio-containment pods, and interactive Maintenance Lockers in ~26 draw calls total!
 */
export function buildArchitecturalKit(
  level: LevelState,
  decals: FacilityDecalTextures,
): ArchitecturalKitHandle {
  const group = new THREE.Group();
  group.name = 'ArchitecturalKit';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const lockerInteractables: THREE.Object3D[] = [];
  const dummy = new THREE.Object3D();

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x26303d,
    roughness: 0.42,
    metalness: 0.78,
  });
  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: 0x1b222c,
    roughness: 0.5,
    metalness: 0.72,
  });
  const brushedAlumMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.28,
    metalness: 0.86,
  });
  const copperMat = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    roughness: 0.34,
    metalness: 0.85,
  });
  const hazardYellowMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.48,
    metalness: 0.25,
  });
  const glassTubeMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.65,
    transparent: true,
    opacity: 0.36,
    roughness: 0.12,
    metalness: 0.1,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.6,
    roughness: 0.2,
  });
  const emergencyStripMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.5,
    roughness: 0.3,
  });
  materials.push(
    darkSteelMat,
    gunmetalMat,
    brushedAlumMat,
    copperMat,
    hazardYellowMat,
    glassTubeMat,
    beaconMat,
    emergencyStripMat,
  );

  // 1. Instanced structural wall pilasters + base plates (2 draw calls for 30 columns)
  const pilasterPositions: [number, number, number][] = [
    [-3.82, 1.7, -3.82],
    [3.82, 1.7, -3.82],
    [-3.82, 1.7, 3.82],
    [3.82, 1.7, 3.82],
    [-3.82, 1.7, 0],
    [3.82, 1.7, 0],
    [-6.0, 1.7, -4.18],
    [-2.5, 1.7, -4.18],
    [2.5, 1.7, -4.18],
    [6.0, 1.7, -4.18],
    [-6.0, 1.7, -7.82],
    [-2.5, 1.7, -7.82],
    [2.5, 1.7, -7.82],
    [6.0, 1.7, -7.82],
    [-13.82, 1.7, -9.5],
    [-13.82, 1.7, -6.0],
    [-13.82, 1.7, -2.5],
    [-11.0, 1.7, -9.82],
    [-11.0, 1.7, -2.18],
    [14.82, 1.7, -9.5],
    [14.82, 1.7, -6.0],
    [14.82, 1.7, -2.5],
    [11.5, 1.7, -9.82],
    [11.5, 1.7, -2.18],
    [-5.82, 1.7, -10.5],
    [-5.82, 1.7, -13.5],
    [5.82, 1.7, -10.5],
    [5.82, 1.7, -13.5],
    [-3.0, 1.7, -15.82],
    [3.0, 1.7, -15.82],
  ];

  const pilasterGeo = new THREE.BoxGeometry(0.24, 3.4, 0.24);
  const footPlateGeo = new THREE.BoxGeometry(0.36, 0.14, 0.36);
  geometries.push(pilasterGeo, footPlateGeo);

  const pilasterInst = new THREE.InstancedMesh(pilasterGeo, darkSteelMat, pilasterPositions.length);
  const footInst = new THREE.InstancedMesh(footPlateGeo, gunmetalMat, pilasterPositions.length);

  pilasterPositions.forEach((pos, idx) => {
    dummy.position.set(pos[0], pos[1], pos[2]);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pilasterInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(pos[0], 0.07, pos[2]);
    dummy.updateMatrix();
    footInst.setMatrixAt(idx, dummy.matrix);
  });
  pilasterInst.receiveShadow = true;
  pilasterInst.castShadow = true;
  group.add(pilasterInst, footInst);

  // 2. Batched Overhead Pipes (3 InstancedMeshes grouped by metal material + 1 cable tray = 4 calls)
  const unitPipeGeo = new THREE.CylinderGeometry(1, 1, 1, 10);
  geometries.push(unitPipeGeo);

  type PipeSpec = [number, number, number, number, number, number];
  const buildPipeBatch = (specs: readonly PipeSpec[], mat: THREE.Material): void => {
    const inst = new THREE.InstancedMesh(unitPipeGeo, mat, specs.length);
    specs.forEach(([x1, z1, x2, z2, y, r], i) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      dummy.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
      if (Math.abs(x2 - x1) > Math.abs(z2 - z1)) {
        dummy.rotation.set(0, 0, Math.PI / 2);
      } else {
        dummy.rotation.set(Math.PI / 2, 0, 0);
      }
      dummy.scale.set(r, len, r);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    group.add(inst);
  };

  buildPipeBatch(
    [
      [-7.8, -4.45, 7.8, -4.45, 3.12, 0.065],
      [-5.4, -8.3, -5.4, -15.6, 3.14, 0.055],
      [5.4, -8.3, 5.4, -15.6, 3.14, 0.055],
    ],
    brushedAlumMat,
  );
  buildPipeBatch(
    [
      [-7.8, -4.68, 7.8, -4.68, 3.12, 0.045],
      [8.2, -4.45, 14.7, -4.45, 3.06, 0.09],
    ],
    copperMat,
  );
  buildPipeBatch(
    [
      [-7.8, -7.55, 7.8, -7.55, 3.14, 0.06],
      [8.2, -7.55, 14.7, -7.55, 3.06, 0.08],
    ],
    darkSteelMat,
  );

  const trayGeo = new THREE.BoxGeometry(15.2, 0.06, 0.36);
  geometries.push(trayGeo);
  const tray = new THREE.Mesh(trayGeo, gunmetalMat);
  tray.position.set(0, 3.24, -5.15);
  group.add(tray);

  // 3. Batched Recessed Armored Doorframes + Emergency Floor Strips (4 InstancedMeshes total!)
  const doorCount = level.doors.length;
  const jambGeo = new THREE.BoxGeometry(0.16, 2.54, 0.38);
  const headerGeo = new THREE.BoxGeometry(1.92, 0.18, 0.4);
  const closerGeo = new THREE.BoxGeometry(0.42, 0.08, 0.12);
  const sillStripGeo = new THREE.BoxGeometry(1.48, 0.015, 0.06);
  geometries.push(jambGeo, headerGeo, closerGeo, sillStripGeo);

  const jambInst = new THREE.InstancedMesh(jambGeo, darkSteelMat, doorCount * 2);
  const headerInst = new THREE.InstancedMesh(headerGeo, gunmetalMat, doorCount);
  const closerInst = new THREE.InstancedMesh(closerGeo, brushedAlumMat, doorCount);
  const sillInst = new THREE.InstancedMesh(sillStripGeo, emergencyStripMat, doorCount);

  const frameParent = new THREE.Object3D();
  const childObj = new THREE.Object3D();
  frameParent.add(childObj);

  level.doors.forEach((door, idx) => {
    frameParent.position.set(door.x, 0, door.z);
    frameParent.rotation.set(0, door.axis === 'z' ? Math.PI / 2 : 0, 0);
    frameParent.updateMatrixWorld(true);

    childObj.position.set(-door.width / 2 - 0.06, (door.height + 0.14) / 2, 0);
    childObj.updateMatrixWorld(true);
    jambInst.setMatrixAt(idx * 2, childObj.matrixWorld);

    childObj.position.set(door.width / 2 + 0.06, (door.height + 0.14) / 2, 0);
    childObj.updateMatrixWorld(true);
    jambInst.setMatrixAt(idx * 2 + 1, childObj.matrixWorld);

    childObj.position.set(0, door.height + 0.07, 0);
    childObj.updateMatrixWorld(true);
    headerInst.setMatrixAt(idx, childObj.matrixWorld);

    childObj.position.set(-door.width / 2 + 0.32, door.height - 0.08, 0.16);
    childObj.updateMatrixWorld(true);
    closerInst.setMatrixAt(idx, childObj.matrixWorld);

    childObj.position.set(0, 0.008, 0);
    childObj.updateMatrixWorld(true);
    sillInst.setMatrixAt(idx, childObj.matrixWorld);
  });
  group.add(jambInst, headerInst, closerInst, sillInst);

  // 4. Environmental Signage / Stencil Decals near doorways
  const signGeo = new THREE.PlaneGeometry(1.45, 0.68);
  geometries.push(signGeo);
  const addSignPlate = (
    tex: THREE.CanvasTexture,
    x: number,
    y: number,
    z: number,
    rotY: number,
  ): void => {
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      transparent: true,
      roughness: 0.55,
      metalness: 0.25,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    materials.push(mat);
    const plate = new THREE.Mesh(signGeo, mat);
    plate.position.set(x, y, z);
    plate.rotation.y = rotY;
    group.add(plate);
  };

  addSignPlate(decals.sectorSecurity, 0, 2.86, -3.82, 0);
  addSignPlate(decals.bioLab, 0, 2.86, -7.82, 0);
  addSignPlate(decals.storageBay, -7.82, 2.86, -6.0, Math.PI / 2);
  addSignPlate(decals.highVoltage, 7.82, 2.86, -6.0, -Math.PI / 2);
  addSignPlate(decals.sectorCorridor, 0, 2.86, -4.18, Math.PI);

  // 5. Batched Security Office Server Racks (2 InstancedMeshes + 1 LED InstancedMesh) + Chair
  const rackGeo = new THREE.BoxGeometry(0.76, 2.3, 0.62);
  const rackFrontGeo = new THREE.BoxGeometry(0.68, 2.1, 0.04);
  geometries.push(rackGeo, rackFrontGeo);

  const rackPositions: [number, number, number][] = [
    [-3.45, 1.15, -1.7],
    [-3.45, 1.15, -0.82],
  ];
  const rackInst = new THREE.InstancedMesh(rackGeo, gunmetalMat, rackPositions.length);
  const rackFrontInst = new THREE.InstancedMesh(rackFrontGeo, darkSteelMat, rackPositions.length);
  rackPositions.forEach(([rx, ry, rz], i) => {
    dummy.position.set(rx, ry, rz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    rackInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(rx + 0.37, ry, rz);
    dummy.updateMatrix();
    rackFrontInst.setMatrixAt(i, dummy.matrix);
  });
  rackInst.castShadow = true;
  rackInst.receiveShadow = true;
  group.add(rackInst, rackFrontInst);

  const ledGeo = new THREE.BoxGeometry(0.03, 0.025, 0.06);
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  geometries.push(ledGeo);
  materials.push(ledMat);
  const ledCount = 32;
  const serverLeds = new THREE.InstancedMesh(ledGeo, ledMat, ledCount);
  const ledColor = new THREE.Color();
  for (let i = 0; i < ledCount; i++) {
    const rackIdx = i < 16 ? 0 : 1;
    const localIdx = i % 16;
    const row = Math.floor(localIdx / 2);
    const col = localIdx % 2;
    const baseZ = rackIdx === 0 ? -1.7 : -0.82;
    dummy.position.set(-3.06, 0.55 + row * 0.21, baseZ - 0.14 + col * 0.28);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    serverLeds.setMatrixAt(i, dummy.matrix);
    ledColor.setHex(i % 5 === 0 ? 0xf59e0b : i % 3 === 0 ? 0x22d3ee : 0x4ade80);
    serverLeds.setColorAt(i, ledColor);
  }
  group.add(serverLeds);

  // Office swivel chair
  const chairGroup = new THREE.Group();
  chairGroup.position.set(-2.0, 0, 2.45);
  chairGroup.rotation.y = 0.45;
  const chairBaseGeo = new THREE.CylinderGeometry(0.28, 0.32, 0.06, 8);
  const chairStemGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.42, 8);
  const chairSeatGeo = new THREE.BoxGeometry(0.5, 0.08, 0.48);
  const chairBackGeo = new THREE.BoxGeometry(0.46, 0.52, 0.07);
  geometries.push(chairBaseGeo, chairStemGeo, chairSeatGeo, chairBackGeo);
  const cBase = new THREE.Mesh(chairBaseGeo, darkSteelMat);
  cBase.position.y = 0.03;
  const cStem = new THREE.Mesh(chairStemGeo, brushedAlumMat);
  cStem.position.y = 0.24;
  const cSeat = new THREE.Mesh(chairSeatGeo, gunmetalMat);
  cSeat.position.y = 0.48;
  const cBack = new THREE.Mesh(chairBackGeo, gunmetalMat);
  cBack.position.set(0, 0.78, 0.22);
  chairGroup.add(cBase, cStem, cSeat, cBack);
  group.add(chairGroup);

  // 6. Generator Bay Hero Assembly: Spinning Flywheel, Batched Copper Coils & Rotating Beacon
  const genFlywheelGroup = new THREE.Group();
  genFlywheelGroup.position.set(11.08, 0.95, -6.0);
  const wheelRimGeo = new THREE.TorusGeometry(0.48, 0.08, 10, 24);
  const wheelHubGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.2, 12);
  const wheelSpokeGeo = new THREE.BoxGeometry(0.08, 0.92, 0.06);
  geometries.push(wheelRimGeo, wheelHubGeo, wheelSpokeGeo);

  const wheelRim = new THREE.Mesh(wheelRimGeo, brushedAlumMat);
  wheelRim.rotation.y = Math.PI / 2;
  const wheelHub = new THREE.Mesh(wheelHubGeo, copperMat);
  wheelHub.rotation.z = Math.PI / 2;
  const spokeA = new THREE.Mesh(wheelSpokeGeo, darkSteelMat);
  const spokeB = new THREE.Mesh(wheelSpokeGeo, darkSteelMat);
  spokeB.rotation.x = Math.PI / 2;
  genFlywheelGroup.add(wheelRim, wheelHub, spokeA, spokeB);
  group.add(genFlywheelGroup);

  const coilGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.55, 14);
  geometries.push(coilGeo);
  const coilInst = new THREE.InstancedMesh(coilGeo, copperMat, 3);
  for (let i = 0; i < 3; i++) {
    dummy.position.set(12.2, 2.06, -6.75 + i * 0.75);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    coilInst.setMatrixAt(i, dummy.matrix);
  }
  coilInst.castShadow = true;
  group.add(coilInst);

  const beaconPivot = new THREE.Group();
  beaconPivot.position.set(11.5, 1.92, -6.0);
  const beaconDomeGeo = new THREE.CylinderGeometry(0.11, 0.14, 0.22, 12);
  const beaconConeGeo = new THREE.ConeGeometry(0.45, 2.4, 12, 1, true);
  beaconConeGeo.translate(0, -1.2, 0);
  beaconConeGeo.rotateZ(Math.PI / 2);
  const beaconConeMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  geometries.push(beaconDomeGeo, beaconConeGeo);
  materials.push(beaconConeMat);

  const beaconDome = new THREE.Mesh(beaconDomeGeo, beaconMat);
  const beaconCone = new THREE.Mesh(beaconConeGeo, beaconConeMat);
  beaconCone.position.y = 0.04;
  beaconPivot.add(beaconDome, beaconCone);
  group.add(beaconPivot);

  // 7. Batched Research Lab Bio-Containment Pods (3 InstancedMeshes instead of 16 meshes!)
  const podBaseGeo = new THREE.CylinderGeometry(0.48, 0.52, 0.34, 16);
  const podGlassGeo = new THREE.CylinderGeometry(0.38, 0.38, 2.3, 18, 1, true);
  const podCoreGeo = new THREE.CylinderGeometry(0.12, 0.16, 1.85, 10);
  const podCoreMat = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    emissive: 0x0891b2,
    emissiveIntensity: 1.4,
    roughness: 0.3,
  });
  geometries.push(podBaseGeo, podGlassGeo, podCoreGeo);
  materials.push(podCoreMat);

  const podSpots: [number, number][] = [
    [-5.1, -15.0],
    [5.1, -15.0],
    [-5.1, -9.1],
    [5.1, -9.1],
  ];
  const podCapInst = new THREE.InstancedMesh(podBaseGeo, darkSteelMat, podSpots.length * 2);
  const podGlassInst = new THREE.InstancedMesh(podGlassGeo, glassTubeMat, podSpots.length);
  const podCoreInst = new THREE.InstancedMesh(podCoreGeo, podCoreMat, podSpots.length);
  podSpots.forEach(([px, pz], idx) => {
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);

    dummy.position.set(px, 0.17, pz);
    dummy.updateMatrix();
    podCapInst.setMatrixAt(idx * 2, dummy.matrix);

    dummy.position.set(px, 2.82, pz);
    dummy.updateMatrix();
    podCapInst.setMatrixAt(idx * 2 + 1, dummy.matrix);

    dummy.position.set(px, 1.5, pz);
    dummy.updateMatrix();
    podGlassInst.setMatrixAt(idx, dummy.matrix);
    podCoreInst.setMatrixAt(idx, dummy.matrix);
  });
  group.add(podCapInst, podGlassInst, podCoreInst);

  // 8. Batched Maintenance Hiding Lockers (3 InstancedMeshes for bodies/trims/vents + 3 raycastable doors)
  const lockerBodyGeo = new THREE.BoxGeometry(0.84, 2.15, 0.72);
  const lockerDoorGeo = new THREE.BoxGeometry(0.76, 2.02, 0.05);
  const lockerVentGeo = new THREE.BoxGeometry(0.52, 0.04, 0.07);
  const lockerTrimGeo = new THREE.BoxGeometry(0.86, 0.08, 0.74);
  geometries.push(lockerBodyGeo, lockerDoorGeo, lockerVentGeo, lockerTrimGeo);

  const lCount = FACILITY_LOCKERS.length;
  const lockerBodyInst = new THREE.InstancedMesh(lockerBodyGeo, gunmetalMat, lCount);
  const lockerTrimInst = new THREE.InstancedMesh(lockerTrimGeo, hazardYellowMat, lCount);
  const lockerVentInst = new THREE.InstancedMesh(lockerVentGeo, brushedAlumMat, lCount * 4);
  lockerBodyInst.castShadow = true;
  lockerBodyInst.receiveShadow = true;

  FACILITY_LOCKERS.forEach((lk, idx) => {
    frameParent.position.set(lk.x, 0, lk.z);
    frameParent.rotation.set(0, lk.facingYaw, 0);
    frameParent.updateMatrixWorld(true);

    childObj.position.set(0, 1.075, 0);
    childObj.updateMatrixWorld(true);
    lockerBodyInst.setMatrixAt(idx, childObj.matrixWorld);

    childObj.position.set(0, 2.18, 0);
    childObj.updateMatrixWorld(true);
    lockerTrimInst.setMatrixAt(idx, childObj.matrixWorld);

    for (let s = 0; s < 4; s++) {
      childObj.position.set(0, 1.48 + s * 0.09, 0.36);
      childObj.updateMatrixWorld(true);
      lockerVentInst.setMatrixAt(idx * 4 + s, childObj.matrixWorld);
    }

    // Individual raycastable door panel
    const doorPanel = new THREE.Mesh(lockerDoorGeo, darkSteelMat);
    const localDoor = new THREE.Vector3(0, 1.075, 0.35).applyMatrix4(frameParent.matrixWorld);
    doorPanel.position.copy(localDoor);
    doorPanel.rotation.y = lk.facingYaw;
    doorPanel.userData = {
      interactableType: 'locker',
      lockerId: lk.id,
      label: lk.label,
    };
    lockerInteractables.push(doorPanel);
    group.add(doorPanel);
  });
  group.add(lockerBodyInst, lockerTrimInst, lockerVentInst);

  let flywheelSpeed = 4.5;

  return {
    group,
    lockerInteractables,
    update: (dt: number, elapsedTime: number, dimFactor: number, isBlackout: boolean) => {
      const targetSpeed = isBlackout ? 0 : 2.5 + dimFactor * 4.5;
      flywheelSpeed += (targetSpeed - flywheelSpeed) * Math.min(1, dt * 3.5);
      genFlywheelGroup.rotation.x += flywheelSpeed * dt;

      if (!isBlackout) {
        beaconPivot.rotation.y = elapsedTime * 3.2;
        beaconMat.emissiveIntensity = 1.8 + Math.sin(elapsedTime * 6.4) * 0.7;
        beaconConeMat.opacity = 0.14 * Math.max(0.35, dimFactor);
      } else {
        beaconMat.emissiveIntensity = 0.08;
        beaconConeMat.opacity = 0;
      }

      podCoreMat.emissiveIntensity = isBlackout
        ? 0.25
        : (0.9 + Math.sin(elapsedTime * 2.2) * 0.3) * Math.max(0.4, dimFactor);

      emergencyStripMat.emissiveIntensity = isBlackout
        ? 2.0 + Math.sin(elapsedTime * 4.0) * 0.4
        : 0.75;

      for (let i = 0; i < ledCount; i++) {
        const blink = !isBlackout && Math.sin(elapsedTime * (2.5 + (i % 7) * 0.9) + i * 1.7) > -0.2;
        if (blink) {
          ledColor.setHex(i % 5 === 0 ? 0xf59e0b : i % 3 === 0 ? 0x22d3ee : 0x4ade80);
        } else {
          ledColor.setHex(0x0b111c);
        }
        serverLeds.setColorAt(i, ledColor);
      }
      if (serverLeds.instanceColor) {
        serverLeds.instanceColor.needsUpdate = true;
      }
    },
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
