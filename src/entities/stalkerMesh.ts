import * as THREE from 'three';
import { tileableFbm2D } from '../world/noise2d';
import type { StalkerSnapshot } from './stalker';

function createOrganicFleshTextures(): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 256;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  if (aCtx && bCtx) {
    const aImg = aCtx.createImageData(size, size);
    const bImg = bCtx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const macro = tileableFbm2D(u, v, 5, 4, 73);
        const sinew = tileableFbm2D(u * 2, v * 0.75, 14, 3, 199);
        const pores = tileableFbm2D(u, v, 32, 2, 311);
        const ridge = Math.abs(sinew - 0.5) * 2.0;

        // Desaturated necrotic charcoal-ash flesh with darker recessed striations
        const base = 16 + macro * 24 + ridge * 16 + (pores - 0.5) * 10;
        const idx = (y * size + x) * 4;
        aImg.data[idx] = Math.max(6, Math.min(92, Math.round(base * 0.94)));
        aImg.data[idx + 1] = Math.max(6, Math.min(90, Math.round(base * 0.9)));
        aImg.data[idx + 2] = Math.max(8, Math.min(96, Math.round(base * 0.96)));
        aImg.data[idx + 3] = 255;

        const h = Math.max(0, Math.min(255, Math.round(90 + ridge * 135 + (pores - 0.5) * 40)));
        bImg.data[idx] = h;
        bImg.data[idx + 1] = h;
        bImg.data[idx + 2] = h;
        bImg.data[idx + 3] = 255;
      }
    }
    aCtx.putImageData(aImg, 0, 0);
    bCtx.putImageData(bImg, 0, 0);
  }

  const albedo = new THREE.CanvasTexture(albedoCanvas);
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.needsUpdate = true;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.needsUpdate = true;

  return { albedo, bump };
}

interface FrozenStatuePose {
  bodyY: number;
  bodyPitch: number;
  bodyRoll: number;
  headPitch: number;
  headRoll: number;
  jawOpen: number;
  lHip: number;
  rHip: number;
  lKnee: number;
  rKnee: number;
  lShoulderX: number;
  lShoulderZ: number;
  lElbow: number;
  rShoulderX: number;
  rShoulderZ: number;
  rElbow: number;
}

const FROZEN_STATUE_POSES: readonly FrozenStatuePose[] = [
  // 0: Reaching Grasp — right bony claw lunging straight toward camera, snapped neck
  {
    bodyY: 0.0,
    bodyPitch: 0.24,
    bodyRoll: -0.09,
    headPitch: -0.22,
    headRoll: 0.62,
    jawOpen: 0.48,
    lHip: -0.25,
    rHip: 0.35,
    lKnee: 0.35,
    rKnee: 0.15,
    lShoulderX: -0.42,
    lShoulderZ: 0.18,
    lElbow: -0.75,
    rShoulderX: -1.48,
    rShoulderZ: -0.1,
    rElbow: -0.22,
  },
  // 1: Low Predator Crouch — hunched close to wet floor staring straight up
  {
    bodyY: -0.28,
    bodyPitch: 0.46,
    bodyRoll: 0.08,
    headPitch: -0.62,
    headRoll: -0.34,
    jawOpen: 0.36,
    lHip: -0.82,
    rHip: -0.65,
    lKnee: 1.15,
    rKnee: 0.95,
    lShoulderX: -1.15,
    lShoulderZ: 0.28,
    lElbow: -0.35,
    rShoulderX: -0.95,
    rShoulderZ: -0.32,
    rElbow: -0.52,
  },
  // 2: Broken Spine Lean — extreme unnatural lateral torso tilt, dragging left arm
  {
    bodyY: -0.04,
    bodyPitch: 0.12,
    bodyRoll: 0.42,
    headPitch: -0.1,
    headRoll: -0.78,
    jawOpen: 0.52,
    lHip: 0.12,
    rHip: -0.28,
    lKnee: 0.2,
    rKnee: 0.45,
    lShoulderX: -0.15,
    lShoulderZ: 0.34,
    lElbow: -0.1,
    rShoulderX: -1.72,
    rShoulderZ: -0.45,
    rElbow: -0.85,
  },
  // 3: Corridor Ambush — elongated arms splayed wide, head thrown back
  {
    bodyY: 0.05,
    bodyPitch: -0.12,
    bodyRoll: 0.04,
    headPitch: 0.26,
    headRoll: 0.28,
    jawOpen: 0.62,
    lHip: -0.18,
    rHip: 0.18,
    lKnee: 0.15,
    rKnee: 0.22,
    lShoulderX: -0.92,
    lShoulderZ: 0.92,
    lElbow: -0.38,
    rShoulderX: -0.86,
    rShoulderZ: -0.88,
    rElbow: -0.44,
  },
  // 4: Mid-Lunge Freeze — violent sprint stride caught mid-air, claws at throat height
  {
    bodyY: 0.06,
    bodyPitch: 0.34,
    bodyRoll: -0.14,
    headPitch: -0.32,
    headRoll: -0.45,
    jawOpen: 0.56,
    lHip: -0.68,
    rHip: 0.62,
    lKnee: 0.92,
    rKnee: 0.28,
    lShoulderX: -1.35,
    lShoulderZ: 0.15,
    lElbow: -0.55,
    rShoulderX: -1.22,
    rShoulderZ: -0.2,
    rElbow: -0.42,
  },
  // 5: Doorframe Peek — hunched tight shoulders, head craned horizontally sideways
  {
    bodyY: -0.08,
    bodyPitch: 0.2,
    bodyRoll: -0.28,
    headPitch: -0.16,
    headRoll: 0.88,
    jawOpen: 0.28,
    lHip: -0.22,
    rHip: -0.18,
    lKnee: 0.38,
    rKnee: 0.34,
    lShoulderX: -0.65,
    lShoulderZ: -0.12,
    lElbow: -1.12,
    rShoulderX: -0.78,
    rShoulderZ: 0.1,
    rElbow: -0.95,
  },
];

/**
 * Uncanny organic Stalker silhouette with procedural mottled flesh bump maps,
 * deeply recessed eye sockets with faint tapetum pinpricks, unhinged jaw cavity,
 * tattered dark shroud strips, irregular bony claws, and 6 contorted statue freeze poses.
 */
export class StalkerVisual {
  readonly group: THREE.Group;
  private readonly bodyGroup: THREE.Group;
  private readonly headGroup: THREE.Group;
  private readonly jawPivot: THREE.Group;
  private readonly leftHip: THREE.Group;
  private readonly rightHip: THREE.Group;
  private readonly leftKnee: THREE.Group;
  private readonly rightKnee: THREE.Group;
  private readonly leftShoulder: THREE.Group;
  private readonly rightShoulder: THREE.Group;
  private readonly leftElbow: THREE.Group;
  private readonly rightElbow: THREE.Group;
  private readonly shroudStrips: THREE.Mesh[] = [];
  private readonly eyeMat: THREE.MeshStandardMaterial;
  private readonly veinMat: THREE.MeshStandardMaterial;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'StalkerVisual';

    this.bodyGroup = new THREE.Group();
    this.group.add(this.bodyGroup);

    const { albedo, bump } = createOrganicFleshTextures();
    this.textures.push(albedo, bump);

    const fleshMat = new THREE.MeshStandardMaterial({
      color: 0x3a3735,
      map: albedo,
      bumpMap: bump,
      bumpScale: 0.045,
      roughness: 0.72,
      metalness: 0.14,
    });
    const boneMat = new THREE.MeshStandardMaterial({
      color: 0x5c574d,
      map: albedo,
      bumpMap: bump,
      bumpScale: 0.035,
      roughness: 0.68,
      metalness: 0.12,
    });
    const voidSocketMat = new THREE.MeshStandardMaterial({
      color: 0x040406,
      roughness: 0.95,
      metalness: 0.0,
    });
    const shroudMat = new THREE.MeshStandardMaterial({
      color: 0x141518,
      map: albedo,
      roughness: 0.92,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    this.veinMat = new THREE.MeshStandardMaterial({
      color: 0x2a2f36,
      bumpMap: bump,
      bumpScale: 0.025,
      emissive: 0x000000,
      emissiveIntensity: 0,
      roughness: 0.42,
      metalness: 0.24,
    });
    // Subtle animalistic tapetum pinprick — eerie dim reflection, not bright cartoon orbs
    this.eyeMat = new THREE.MeshStandardMaterial({
      color: 0xf4ecd8,
      emissive: 0xe2c799,
      emissiveIntensity: 1.5,
      roughness: 0.15,
    });
    this.materials.push(fleshMat, boneMat, voidSocketMat, shroudMat, this.veinMat, this.eyeMat);

    // Tall, gaunt asymmetric torso & twisted knotted spine
    const pelvisGeo = new THREE.CapsuleGeometry(0.12, 0.16, 6, 10);
    pelvisGeo.rotateZ(Math.PI / 2);
    const spineGeo = new THREE.CapsuleGeometry(0.082, 0.78, 8, 12);
    const chestGeo = new THREE.DodecahedronGeometry(0.22, 1);
    chestGeo.scale(1.04, 1.18, 0.64);
    const clavicleGeo = new THREE.CapsuleGeometry(0.032, 0.46, 5, 8);
    clavicleGeo.rotateZ(Math.PI / 2);
    const ribGeo = new THREE.TorusGeometry(0.18, 0.018, 6, 14, Math.PI * 1.42);
    const vertebraGeo = new THREE.ConeGeometry(0.036, 0.14, 5);
    this.geometries.push(pelvisGeo, spineGeo, chestGeo, clavicleGeo, ribGeo, vertebraGeo);

    const pelvis = new THREE.Mesh(pelvisGeo, fleshMat);
    pelvis.position.set(0, 1.0, 0);
    const spine = new THREE.Mesh(spineGeo, fleshMat);
    spine.position.set(0, 1.38, 0.05);
    spine.rotation.x = 0.22;
    spine.rotation.z = 0.06;
    spine.castShadow = true;

    const chest = new THREE.Mesh(chestGeo, fleshMat);
    chest.position.set(0, 1.62, -0.02);
    chest.castShadow = true;

    const clavicle = new THREE.Mesh(clavicleGeo, boneMat);
    clavicle.position.set(0, 1.76, -0.05);
    clavicle.rotation.z = 0.09; // Slight anatomical asymmetry
    this.bodyGroup.add(pelvis, spine, chest, clavicle);

    // Exposed cracked ribcage + irregular jagged dorsal spine ridge
    for (let i = 0; i < 5; i++) {
      const rib = new THREE.Mesh(ribGeo, this.veinMat);
      rib.position.set(0, 1.24 + i * 0.105, -0.02);
      rib.rotation.x = Math.PI / 2 + 0.18;
      rib.rotation.z = -Math.PI * 0.21 + (i % 2 === 0 ? 0.05 : -0.04);
      rib.scale.setScalar(0.76 + i * 0.075);
      this.bodyGroup.add(rib);

      const spike = new THREE.Mesh(vertebraGeo, boneMat);
      spike.position.set((i % 2 === 0 ? 1 : -1) * 0.015, 1.18 + i * 0.14, 0.14 + i * 0.01);
      spike.rotation.x = Math.PI * 0.44;
      this.bodyGroup.add(spike);
    }

    // Ragged hanging dark fabric/shroud tatters breaking up the silhouette in flashlight cones
    const shroudGeo = new THREE.PlaneGeometry(0.14, 0.74, 2, 4);
    shroudGeo.translate(0, -0.37, 0);
    this.geometries.push(shroudGeo);
    const shroudConfigs: [number, number, number, number][] = [
      [-0.24, 1.72, 0.06, 0.18],
      [0.23, 1.74, 0.05, -0.22],
      [-0.14, 1.14, 0.11, 0.12],
      [0.13, 1.12, 0.1, -0.15],
      [0.0, 1.68, 0.16, 0.05],
    ];
    for (const [sx, sy, sz, rotY] of shroudConfigs) {
      const strip = new THREE.Mesh(shroudGeo, shroudMat);
      strip.position.set(sx, sy, sz);
      strip.rotation.y = rotY;
      strip.castShadow = true;
      this.shroudStrips.push(strip);
      this.bodyGroup.add(strip);
    }

    // Elongated spindly legs
    const thighGeo = new THREE.CapsuleGeometry(0.058, 0.48, 6, 10);
    thighGeo.translate(0, -0.26, 0);
    const shinGeo = new THREE.CapsuleGeometry(0.042, 0.5, 6, 10);
    shinGeo.translate(0, -0.27, 0);
    this.geometries.push(thighGeo, shinGeo);

    const buildLeg = (side: number): { hip: THREE.Group; knee: THREE.Group } => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.15, 1.0, 0);
      const thigh = new THREE.Mesh(thighGeo, fleshMat);
      thigh.castShadow = true;
      const knee = new THREE.Group();
      knee.position.set(0, -0.5, 0);
      const shin = new THREE.Mesh(shinGeo, fleshMat);
      shin.castShadow = true;
      knee.add(shin);
      hip.add(thigh, knee);
      this.bodyGroup.add(hip);
      return { hip, knee };
    };
    const lLeg = buildLeg(-1);
    const rLeg = buildLeg(1);
    this.leftHip = lLeg.hip;
    this.leftKnee = lLeg.knee;
    this.rightHip = rLeg.hip;
    this.rightKnee = rLeg.knee;

    // Unnaturally long hanging arms ending in crooked multi-jointed bony fingers
    const upperArmGeo = new THREE.CapsuleGeometry(0.044, 0.5, 6, 10);
    upperArmGeo.translate(0, -0.27, 0);
    const foreArmGeo = new THREE.CapsuleGeometry(0.034, 0.56, 6, 10);
    foreArmGeo.translate(0, -0.29, 0);
    const knuckleGeo = new THREE.CapsuleGeometry(0.011, 0.12, 4, 6);
    knuckleGeo.translate(0, -0.06, 0);
    const tipGeo = new THREE.ConeGeometry(0.01, 0.16, 5);
    tipGeo.rotateX(Math.PI);
    tipGeo.translate(0, -0.08, 0);
    this.geometries.push(upperArmGeo, foreArmGeo, knuckleGeo, tipGeo);

    const buildArm = (side: number): { shoulder: THREE.Group; elbow: THREE.Group } => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.27, 1.72 + (side < 0 ? 0.03 : -0.02), -0.03);
      const upper = new THREE.Mesh(upperArmGeo, fleshMat);
      upper.castShadow = true;
      const elbow = new THREE.Group();
      elbow.position.set(0, -0.52, 0);
      const fore = new THREE.Mesh(foreArmGeo, fleshMat);
      fore.castShadow = true;
      elbow.add(fore);

      // 4 irregular splayed crooked fingers
      for (let c = 0; c < 4; c++) {
        const fingerBase = new THREE.Group();
        const spread = (c - 1.5) * 0.024;
        fingerBase.position.set(spread, -0.56, -0.015);
        fingerBase.rotation.z = (c - 1.5) * 0.14;
        fingerBase.rotation.x = -0.24 - (c % 2) * 0.14;

        const prox = new THREE.Mesh(knuckleGeo, boneMat);
        const dist = new THREE.Mesh(tipGeo, boneMat);
        dist.position.set(0, -0.12, -0.015);
        dist.rotation.x = -0.38;
        fingerBase.add(prox, dist);
        elbow.add(fingerBase);
      }
      shoulder.add(upper, elbow);
      this.bodyGroup.add(shoulder);
      return { shoulder, elbow };
    };
    const lArm = buildArm(-1);
    const rArm = buildArm(1);
    this.leftShoulder = lArm.shoulder;
    this.leftElbow = lArm.elbow;
    this.rightShoulder = rArm.shoulder;
    this.rightElbow = rArm.elbow;

    // Gaunt elongated skull with sunken black eye hollows, tiny tapetum glint & unhinged jaw
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.84, -0.1);

    const neckGeo = new THREE.CylinderGeometry(0.056, 0.082, 0.22, 8);
    const skullGeo = new THREE.IcosahedronGeometry(0.15, 2);
    skullGeo.scale(0.8, 1.28, 1.06);
    const browGeo = new THREE.BoxGeometry(0.21, 0.042, 0.09);
    const socketGeo = new THREE.SphereGeometry(0.04, 8, 8);
    socketGeo.scale(1.15, 0.85, 0.65);
    const eyeGeo = new THREE.SphereGeometry(0.011, 8, 8);
    const mouthCavityGeo = new THREE.CylinderGeometry(0.068, 0.048, 0.15, 8);
    const jawBoneGeo = new THREE.CapsuleGeometry(0.055, 0.12, 6, 8);
    const toothGeo = new THREE.ConeGeometry(0.008, 0.042, 4);
    this.geometries.push(
      neckGeo,
      skullGeo,
      browGeo,
      socketGeo,
      eyeGeo,
      mouthCavityGeo,
      jawBoneGeo,
      toothGeo,
    );

    const neck = new THREE.Mesh(neckGeo, fleshMat);
    neck.rotation.x = 0.38;

    const skull = new THREE.Mesh(skullGeo, boneMat);
    skull.position.set(0, 0.18, -0.04);
    skull.castShadow = true;

    const brow = new THREE.Mesh(browGeo, fleshMat);
    brow.position.set(0, 0.22, -0.145);
    brow.rotation.z = -0.06;

    // Deep pitch-black orbital hollows
    const leftSocket = new THREE.Mesh(socketGeo, voidSocketMat);
    leftSocket.position.set(-0.052, 0.175, -0.165);
    const rightSocket = new THREE.Mesh(socketGeo, voidSocketMat);
    rightSocket.position.set(0.052, 0.175, -0.165);

    // Pinprick pale glints recessed deep inside sockets
    const leftEye = new THREE.Mesh(eyeGeo, this.eyeMat);
    leftEye.position.set(-0.052, 0.174, -0.178);
    const rightEye = new THREE.Mesh(eyeGeo, this.eyeMat);
    rightEye.position.set(0.052, 0.174, -0.178);

    const mouthCavity = new THREE.Mesh(mouthCavityGeo, voidSocketMat);
    mouthCavity.position.set(0, 0.05, -0.12);

    this.jawPivot = new THREE.Group();
    this.jawPivot.position.set(0, 0.08, -0.06);
    const jawBone = new THREE.Mesh(jawBoneGeo, fleshMat);
    jawBone.position.set(0, -0.075, -0.065);
    jawBone.rotation.x = -0.15;
    this.jawPivot.add(jawBone);

    // Jagged sparse teeth along jaw rim
    for (let t = -2; t <= 2; t++) {
      const tooth = new THREE.Mesh(toothGeo, boneMat);
      tooth.position.set(t * 0.022, -0.02, -0.115 + Math.abs(t) * 0.008);
      this.jawPivot.add(tooth);
    }

    this.headGroup.add(
      neck,
      skull,
      brow,
      leftSocket,
      rightSocket,
      leftEye,
      rightEye,
      mouthCavity,
      this.jawPivot,
    );
    this.bodyGroup.add(this.headGroup);
  }

  sync(
    snapshot: StalkerSnapshot,
    elapsedTime: number,
    playerEyePos?: { x: number; y: number; z: number },
  ): void {
    this.group.position.set(snapshot.x, snapshot.y, snapshot.z);
    this.group.rotation.y = snapshot.yaw;

    // Unnerving eye-line lock toward player
    let trackYaw = 0;
    if (playerEyePos && (snapshot.state === 'hunt' || snapshot.state === 'frozen')) {
      const dx = playerEyePos.x - snapshot.x;
      const dz = playerEyePos.z - snapshot.z;
      const worldYawToPlayer = Math.atan2(-dx, -dz);
      let rel = ((worldYawToPlayer - snapshot.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (rel < -Math.PI) rel += Math.PI * 2;
      trackYaw = Math.max(-0.92, Math.min(0.92, rel));
    }
    this.headGroup.rotation.y = trackYaw;

    if (snapshot.state === 'frozen') {
      // Hold one of 6 terrifying Weeping-Angel statue poses dead-still with barely visible micro-tremor
      const pose = FROZEN_STATUE_POSES[snapshot.frozenPoseIndex % FROZEN_STATUE_POSES.length];
      if (!pose) return;
      const microTremor = Math.sin(snapshot.frozenStutterPhase * 1.4) * 0.005;

      this.bodyGroup.position.set(microTremor, pose.bodyY, 0);
      this.bodyGroup.rotation.x = pose.bodyPitch;
      this.bodyGroup.rotation.z = pose.bodyRoll;

      this.headGroup.rotation.x = pose.headPitch;
      this.headGroup.rotation.z = pose.headRoll + microTremor * 3.0;
      this.jawPivot.rotation.x = pose.jawOpen;

      this.leftHip.rotation.x = pose.lHip;
      this.rightHip.rotation.x = pose.rHip;
      this.leftKnee.rotation.x = pose.lKnee;
      this.rightKnee.rotation.x = pose.rKnee;

      this.leftShoulder.rotation.x = pose.lShoulderX;
      this.leftShoulder.rotation.z = pose.lShoulderZ;
      this.leftElbow.rotation.x = pose.lElbow;

      this.rightShoulder.rotation.x = pose.rShoulderX;
      this.rightShoulder.rotation.z = pose.rShoulderZ;
      this.rightElbow.rotation.x = pose.rElbow;

      // Subtle cold tapetum stare & hairline frost veins (not cartoon neon)
      this.eyeMat.color.setHex(0xdbeafe);
      this.eyeMat.emissive.setHex(0x93c5fd);
      this.eyeMat.emissiveIntensity = 1.15;
      this.veinMat.emissive.setHex(0x38bdf8);
      this.veinMat.emissiveIntensity = 0.55;
    } else if (snapshot.state === 'hunt' || snapshot.state === 'retreat') {
      const rate = snapshot.flickerBurstActive ? 16.0 : 9.2;
      const stride = Math.sin(elapsedTime * rate);
      this.bodyGroup.position.set(0, Math.abs(stride) * 0.055, 0);
      this.bodyGroup.rotation.x = 0.24;
      this.bodyGroup.rotation.z = Math.sin(elapsedTime * 4.5) * 0.08;

      this.leftHip.rotation.x = stride * 0.54;
      this.rightHip.rotation.x = -stride * 0.54;
      this.leftKnee.rotation.x = Math.max(0, -stride) * 0.65;
      this.rightKnee.rotation.x = Math.max(0, stride) * 0.65;

      this.leftShoulder.rotation.x = -0.52 - stride * 0.48;
      this.leftShoulder.rotation.z = 0.14;
      this.rightShoulder.rotation.x = -0.52 + stride * 0.48;
      this.rightShoulder.rotation.z = -0.14;
      this.leftElbow.rotation.x = -0.55;
      this.rightElbow.rotation.x = -0.55;

      this.headGroup.rotation.z = Math.sin(elapsedTime * 3.1) * 0.34;
      this.headGroup.rotation.x = -0.22;
      this.jawPivot.rotation.x = 0.38 + Math.abs(Math.sin(elapsedTime * 7.5)) * 0.24;

      this.shroudStrips.forEach((s, idx) => {
        s.rotation.x = 0.22 + Math.sin(elapsedTime * 8.0 + idx * 1.3) * 0.14;
      });

      this.eyeMat.color.setHex(0xfde68a);
      this.eyeMat.emissive.setHex(0xd97706);
      this.eyeMat.emissiveIntensity = 2.0;
      this.veinMat.emissive.setHex(0x1f0909);
      this.veinMat.emissiveIntensity = 0.18;
    } else {
      this.bodyGroup.position.set(0, Math.sin(elapsedTime * 1.4) * 0.012, 0);
      this.bodyGroup.rotation.x = 0.08;
      this.bodyGroup.rotation.z = 0.04;
      this.leftHip.rotation.x = 0;
      this.rightHip.rotation.x = 0;
      this.leftKnee.rotation.x = 0;
      this.rightKnee.rotation.x = 0;
      this.leftShoulder.rotation.x = -0.18;
      this.leftShoulder.rotation.z = 0.05;
      this.rightShoulder.rotation.x = -0.22;
      this.rightShoulder.rotation.z = -0.05;
      this.leftElbow.rotation.x = -0.25;
      this.rightElbow.rotation.x = -0.25;
      this.headGroup.rotation.z = Math.sin(elapsedTime * 1.1) * 0.14;
      this.headGroup.rotation.x = -0.06;
      this.jawPivot.rotation.x = 0.14;
      this.eyeMat.color.setHex(0xf4ecd8);
      this.eyeMat.emissive.setHex(0xc2a878);
      this.eyeMat.emissiveIntensity = 0.85;
      this.veinMat.emissive.setHex(0x000000);
      this.veinMat.emissiveIntensity = 0;
    }
  }

  dispose(): void {
    for (const geo of this.geometries) geo.dispose();
    for (const mat of this.materials) mat.dispose();
    for (const tex of this.textures) tex.dispose();
  }
}
