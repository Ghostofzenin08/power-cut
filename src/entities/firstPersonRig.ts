import * as THREE from 'three';
import { REFLECTION_SKIP_LAYER } from '../lighting/wetFloorReflector';

export type LeftHandToolKind = 'none' | 'flare' | 'keycard' | 'fuse';

export interface FirstPersonRigOptions {
  visible: boolean;
  flashlightOn: boolean;
  intensity: number;
  batteryPercent: number;
  strobeActive?: boolean;
  uvActive?: boolean;
  moveSpeed: number;
  crouching: boolean;
  reducedMotion: boolean;
  bodycamMode?: boolean;
  holdActionProgress?: number;
  holdActionKind?: 'refuel' | 'breaker' | null;
}

/**
 * First-person 3D tactical rig with gloved forearms & hands:
 * - Right hand grips the knurled tactical flashlight with spring-damped inertia & diegetic battery LED ring
 * - Left hand performs animated Flare throws, Keycard swipes, and Fuse/Generator hold actions
 * Assigned to REFLECTION_SKIP_LAYER so wet floor reflectors never mirror floating foreground arms.
 */
export class FirstPersonRig {
  readonly root = new THREE.Group();
  private readonly rightArmGroup = new THREE.Group();
  private readonly flashlightBody = new THREE.Group();
  private readonly leftHandGroup = new THREE.Group();
  private readonly leftFlareMesh: THREE.Group;
  private readonly leftCardMesh: THREE.Mesh;
  private readonly leftFuseMesh: THREE.Group;

  private readonly batteryRingMat: THREE.MeshStandardMaterial;
  private readonly lensMat: THREE.MeshStandardMaterial;
  private readonly switchMesh: THREE.Mesh;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private swayYaw = 0;
  private swayPitch = 0;
  private prevYaw = 0;
  private prevPitch = 0;
  private clickRecoil = 0;
  private walkPhase = 0;
  private lastOnState = true;

  private leftAnimKind: LeftHandToolKind = 'none';
  private leftAnimTimer = 0;
  private leftAnimDuration = 0.42;

  private readonly barrelWorldPos = new THREE.Vector3();
  private readonly barrelWorldDir = new THREE.Vector3();

  constructor() {
    this.root.name = 'FirstPersonRig';
    this.root.add(this.rightArmGroup, this.leftHandGroup);

    const sleeveMat = new THREE.MeshStandardMaterial({
      color: 0x171e29,
      roughness: 0.85,
      metalness: 0.12,
    });
    const gloveMat = new THREE.MeshStandardMaterial({
      color: 0x0f131a,
      roughness: 0.65,
      metalness: 0.25,
    });
    const cuffMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.5,
      metalness: 0.55,
    });
    const anodizedMat = new THREE.MeshStandardMaterial({
      color: 0x1c232e,
      roughness: 0.34,
      metalness: 0.86,
    });
    const gripMat = new THREE.MeshStandardMaterial({
      color: 0x11161f,
      roughness: 0.78,
      metalness: 0.32,
    });
    const steelRingMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.24,
      metalness: 0.9,
    });
    this.batteryRingMat = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x22c55e,
      emissiveIntensity: 2.0,
      roughness: 0.2,
    });
    this.lensMat = new THREE.MeshStandardMaterial({
      color: 0xfff8e7,
      emissive: 0xfff1c9,
      emissiveIntensity: 2.8,
      roughness: 0.1,
    });
    const flareMat = new THREE.MeshStandardMaterial({
      color: 0xff3b30,
      emissive: 0xef4444,
      emissiveIntensity: 3.4,
    });
    const cardMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 2.2,
      roughness: 0.2,
      metalness: 0.7,
    });
    const fuseMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.8,
    });
    this.materials.push(
      sleeveMat,
      gloveMat,
      cuffMat,
      anodizedMat,
      gripMat,
      steelRingMat,
      this.batteryRingMat,
      this.lensMat,
      flareMat,
      cardMat,
      fuseMat,
    );

    // --- RIGHT HAND + TACTICAL FLASHLIGHT ---
    const barrelGeo = new THREE.CylinderGeometry(0.024, 0.022, 0.22, 16);
    barrelGeo.rotateX(Math.PI / 2);
    const gripGeo = new THREE.CylinderGeometry(0.026, 0.025, 0.12, 14);
    gripGeo.rotateX(Math.PI / 2);
    const headGeo = new THREE.CylinderGeometry(0.036, 0.025, 0.068, 18);
    headGeo.rotateX(Math.PI / 2);
    const bezelGeo = new THREE.TorusGeometry(0.034, 0.0045, 8, 18);
    const ringGeo = new THREE.TorusGeometry(0.026, 0.0038, 8, 18);
    const lensGeo = new THREE.CircleGeometry(0.031, 18);
    const switchGeo = new THREE.BoxGeometry(0.012, 0.01, 0.024);

    // Gloved palm, wrapped fingers, wrist cuff & tactical forearm
    const forearmGeo = new THREE.CapsuleGeometry(0.044, 0.24, 6, 10);
    forearmGeo.rotateX(Math.PI / 2);
    const cuffGeo = new THREE.CylinderGeometry(0.046, 0.045, 0.036, 12);
    cuffGeo.rotateX(Math.PI / 2);
    const palmGeo = new THREE.BoxGeometry(0.068, 0.056, 0.088);
    const fingerWrapGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.075, 10);
    fingerWrapGeo.rotateX(Math.PI / 2);
    const thumbGeo = new THREE.CapsuleGeometry(0.011, 0.038, 4, 8);
    thumbGeo.rotateX(Math.PI / 2);

    this.geometries.push(
      barrelGeo,
      gripGeo,
      headGeo,
      bezelGeo,
      ringGeo,
      lensGeo,
      switchGeo,
      forearmGeo,
      cuffGeo,
      palmGeo,
      fingerWrapGeo,
      thumbGeo,
    );

    const barrel = new THREE.Mesh(barrelGeo, anodizedMat);
    const grip = new THREE.Mesh(gripGeo, gripMat);
    grip.position.z = 0.04;
    const head = new THREE.Mesh(headGeo, anodizedMat);
    head.position.z = -0.13;
    const bezel = new THREE.Mesh(bezelGeo, steelRingMat);
    bezel.position.z = -0.163;
    const batteryRing = new THREE.Mesh(ringGeo, this.batteryRingMat);
    batteryRing.position.z = -0.075;
    const lens = new THREE.Mesh(lensGeo, this.lensMat);
    lens.position.z = -0.162;
    lens.rotation.y = Math.PI;
    this.switchMesh = new THREE.Mesh(switchGeo, steelRingMat);
    this.switchMesh.position.set(0, 0.026, -0.035);

    const palm = new THREE.Mesh(palmGeo, gloveMat);
    palm.position.set(0.015, -0.026, 0.055);
    const fingerWrap = new THREE.Mesh(fingerWrapGeo, gloveMat);
    fingerWrap.position.set(-0.004, -0.008, 0.025);
    const thumb = new THREE.Mesh(thumbGeo, gloveMat);
    thumb.position.set(-0.012, 0.024, 0.008);
    thumb.rotation.y = 0.25;
    const cuff = new THREE.Mesh(cuffGeo, cuffMat);
    cuff.position.set(0.03, -0.042, 0.125);
    cuff.rotation.set(0.18, -0.12, 0);
    const forearm = new THREE.Mesh(forearmGeo, sleeveMat);
    forearm.position.set(0.052, -0.088, 0.25);
    forearm.rotation.set(0.26, -0.15, 0);

    this.flashlightBody.add(
      barrel,
      grip,
      head,
      bezel,
      batteryRing,
      lens,
      this.switchMesh,
      palm,
      fingerWrap,
      thumb,
      cuff,
      forearm,
    );
    this.flashlightBody.position.set(0.22, -0.18, -0.34);
    this.flashlightBody.rotation.set(0.04, 0.06, -0.06);
    this.rightArmGroup.add(this.flashlightBody);

    // --- LEFT HAND ANIMATED TOOL PROP RIG (Flare / Keycard / Fuse) ---
    const lForearm = new THREE.Mesh(forearmGeo, sleeveMat);
    lForearm.position.set(-0.04, -0.06, 0.2);
    lForearm.rotation.set(0.22, 0.16, 0);
    const lPalm = new THREE.Mesh(palmGeo, gloveMat);
    lPalm.position.set(0, -0.015, 0.04);

    this.leftFlareMesh = new THREE.Group();
    const flareBodyGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.16, 10);
    const flareTipGeo = new THREE.SphereGeometry(0.024, 8, 8);
    this.geometries.push(flareBodyGeo, flareTipGeo);
    const flCyl = new THREE.Mesh(flareBodyGeo, flareMat);
    const flTip = new THREE.Mesh(flareTipGeo, flareMat);
    flTip.position.y = 0.085;
    this.leftFlareMesh.add(flCyl, flTip);
    this.leftFlareMesh.position.set(0.01, 0.04, -0.02);
    this.leftFlareMesh.rotation.z = -0.35;

    const cardGeo = new THREE.BoxGeometry(0.11, 0.008, 0.07);
    this.geometries.push(cardGeo);
    this.leftCardMesh = new THREE.Mesh(cardGeo, cardMat);
    this.leftCardMesh.position.set(0.02, 0.01, -0.04);

    this.leftFuseMesh = new THREE.Group();
    const fCylGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.12, 10);
    fCylGeo.rotateZ(Math.PI / 2);
    this.geometries.push(fCylGeo);
    this.leftFuseMesh.add(new THREE.Mesh(fCylGeo, fuseMat));
    this.leftFuseMesh.position.set(0.02, 0.02, -0.03);

    this.leftHandGroup.add(
      lForearm,
      lPalm,
      this.leftFlareMesh,
      this.leftCardMesh,
      this.leftFuseMesh,
    );
    this.leftHandGroup.visible = false;

    // Assign all meshes in rig to REFLECTION_SKIP_LAYER so wet puddles never mirror foreground hands
    this.root.traverse((obj) => {
      obj.layers.set(REFLECTION_SKIP_LAYER);
    });
  }

  triggerFlareThrow(): void {
    this.leftAnimKind = 'flare';
    this.leftAnimDuration = 0.44;
    this.leftAnimTimer = this.leftAnimDuration;
  }

  triggerKeycardSwipe(): void {
    this.leftAnimKind = 'keycard';
    this.leftAnimDuration = 0.4;
    this.leftAnimTimer = this.leftAnimDuration;
  }

  triggerFuseAction(): void {
    this.leftAnimKind = 'fuse';
    this.leftAnimDuration = 0.42;
    this.leftAnimTimer = this.leftAnimDuration;
  }

  update(
    dt: number,
    elapsedTime: number,
    camera: THREE.PerspectiveCamera,
    opts: FirstPersonRigOptions,
  ): void {
    this.root.visible = opts.visible;
    if (!opts.visible) return;

    if (opts.flashlightOn !== this.lastOnState) {
      this.clickRecoil = 1.0;
      this.lastOnState = opts.flashlightOn;
    }
    this.clickRecoil = Math.max(0, this.clickRecoil - dt * 7.5);

    this.root.position.copy(camera.position);
    this.root.quaternion.copy(camera.quaternion);

    // Spring-damped camera inertia
    const curYaw = camera.rotation.y;
    const curPitch = camera.rotation.x;
    let dYaw = curYaw - this.prevYaw;
    if (dYaw > Math.PI) dYaw -= Math.PI * 2;
    if (dYaw < -Math.PI) dYaw += Math.PI * 2;
    const dPitch = curPitch - this.prevPitch;
    this.prevYaw = curYaw;
    this.prevPitch = curPitch;

    if (!opts.reducedMotion) {
      this.swayYaw +=
        (Math.max(-0.14, Math.min(0.14, dYaw * 1.8)) - this.swayYaw) * Math.min(1, dt * 11);
      this.swayPitch +=
        (Math.max(-0.1, Math.min(0.1, dPitch * 1.8)) - this.swayPitch) * Math.min(1, dt * 11);
      if (opts.moveSpeed > 0.2) {
        this.walkPhase += dt * (opts.moveSpeed > 4.2 ? 12.5 : opts.crouching ? 6.5 : 9.0);
      }
    } else {
      this.swayYaw = 0;
      this.swayPitch = 0;
    }

    const bobX = opts.reducedMotion
      ? 0
      : Math.cos(this.walkPhase * 0.5) * 0.011 * Math.min(1, opts.moveSpeed / 3.5);
    const bobY = opts.reducedMotion
      ? 0
      : Math.abs(Math.sin(this.walkPhase * 0.5)) * 0.014 * Math.min(1, opts.moveSpeed / 3.5);
    const breathY = opts.reducedMotion ? 0 : Math.sin(elapsedTime * 1.7) * 0.003;
    const crouchDrop = opts.crouching ? -0.025 : 0;
    const bcOffsetX = opts.bodycamMode ? 0.055 : 0;
    const bcOffsetY = opts.bodycamMode ? -0.055 : 0;

    this.flashlightBody.position.set(
      0.22 + bcOffsetX - this.swayYaw * 0.16 + bobX,
      -0.185 + bcOffsetY + crouchDrop + this.swayPitch * 0.12 - bobY + breathY - this.clickRecoil * 0.008,
      -0.34 + this.clickRecoil * 0.015,
    );
    this.flashlightBody.rotation.set(
      0.04 + this.swayPitch * 0.65 - this.clickRecoil * 0.07,
      0.07 + this.swayYaw * 0.85,
      -0.06 - this.swayYaw * 0.45,
    );
    this.switchMesh.position.y = opts.flashlightOn ? 0.023 : 0.027;

    // Left hand animation (timed throw/swipe OR continuous hold-to-refuel/breaker pump)
    if (this.leftAnimTimer > 0) {
      this.leftAnimTimer = Math.max(0, this.leftAnimTimer - dt);
      const t = 1 - this.leftAnimTimer / Math.max(0.01, this.leftAnimDuration);
      const arc = Math.sin(t * Math.PI);
      this.leftHandGroup.visible = true;
      this.leftFlareMesh.visible = this.leftAnimKind === 'flare';
      this.leftCardMesh.visible = this.leftAnimKind === 'keycard';
      this.leftFuseMesh.visible = this.leftAnimKind === 'fuse';

      this.leftHandGroup.position.set(
        -0.18 + arc * 0.1,
        -0.26 + arc * 0.15,
        -0.28 - arc * 0.18,
      );
      this.leftHandGroup.rotation.set(-arc * 0.45, arc * 0.25, 0.12);
    } else if (opts.holdActionKind && (opts.holdActionProgress ?? 0) > 0) {
      const pump = Math.sin(elapsedTime * 14) * 0.03;
      this.leftHandGroup.visible = true;
      this.leftFlareMesh.visible = false;
      this.leftCardMesh.visible = false;
      this.leftFuseMesh.visible = opts.holdActionKind === 'breaker';
      this.leftHandGroup.position.set(-0.14, -0.15 + pump, -0.36 - pump);
      this.leftHandGroup.rotation.set(-0.2 + pump * 4, 0.2, 0.1);
    } else {
      this.leftHandGroup.visible = false;
    }

    // Diegetic Battery Ring LED color & UV / Strobe indicator
    if (opts.uvActive) {
      this.batteryRingMat.color.setHex(0xd8b4fe);
      this.batteryRingMat.emissive.setHex(0xa855f7);
      this.batteryRingMat.emissiveIntensity = 3.2;
      this.lensMat.color.setHex(0xe9d5ff);
      this.lensMat.emissive.setHex(0x9333ea);
    } else if (opts.strobeActive) {
      this.batteryRingMat.color.setHex(0x67e8f9);
      this.batteryRingMat.emissive.setHex(0x22d3ee);
      this.batteryRingMat.emissiveIntensity = 4.2;
      this.lensMat.color.setHex(0xe0f2fe);
      this.lensMat.emissive.setHex(0x38bdf8);
    } else {
      this.lensMat.color.setHex(0xfff8e7);
      this.lensMat.emissive.setHex(0xfff1c9);
      if (opts.batteryPercent > 45) {
        this.batteryRingMat.color.setHex(0x4ade80);
        this.batteryRingMat.emissive.setHex(0x22c55e);
        this.batteryRingMat.emissiveIntensity = opts.flashlightOn ? 2.1 : 0.65;
      } else if (opts.batteryPercent > 20) {
        this.batteryRingMat.color.setHex(0xfbbf24);
        this.batteryRingMat.emissive.setHex(0xf59e0b);
        this.batteryRingMat.emissiveIntensity = opts.flashlightOn ? 2.4 : 0.8;
      } else {
        const pulse = 1.2 + Math.sin(elapsedTime * 9.0) * 1.1;
        this.batteryRingMat.color.setHex(0xf87171);
        this.batteryRingMat.emissive.setHex(0xef4444);
        this.batteryRingMat.emissiveIntensity = opts.batteryPercent <= 0 ? 0.1 : pulse;
      }
    }

    this.lensMat.emissiveIntensity = opts.flashlightOn
      ? (opts.strobeActive ? 5.5 : 2.8) * Math.max(0.1, opts.intensity)
      : 0.05;

    this.root.updateMatrixWorld(true);
  }

  getBeamAnchor(): { position: THREE.Vector3; direction: THREE.Vector3 } {
    this.barrelWorldPos.set(0, 0, -0.17);
    this.flashlightBody.localToWorld(this.barrelWorldPos);
    this.barrelWorldDir
      .set(0, 0, -1)
      .transformDirection(this.flashlightBody.matrixWorld)
      .normalize();
    return { position: this.barrelWorldPos, direction: this.barrelWorldDir };
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
