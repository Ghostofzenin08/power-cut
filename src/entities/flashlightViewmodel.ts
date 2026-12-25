import * as THREE from 'three';

/**
 * First-person 3D tactical flashlight viewmodel held in the lower-right foreground.
 * Features spring-damped look inertia, walking sway, click recoil, and a diegetic
 * glowing LED battery-ring collar that shifts Emerald -> Amber -> Pulsing Red.
 */
export class FlashlightViewmodel {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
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

  private readonly barrelWorldPos = new THREE.Vector3();
  private readonly barrelWorldDir = new THREE.Vector3();

  constructor() {
    this.root.name = 'FlashlightViewmodel';
    this.root.add(this.body);

    const anodizedMat = new THREE.MeshStandardMaterial({
      color: 0x1c232e,
      roughness: 0.36,
      metalness: 0.84,
    });
    const gripMat = new THREE.MeshStandardMaterial({
      color: 0x11161f,
      roughness: 0.78,
      metalness: 0.32,
    });
    const steelRingMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.25,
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
    this.materials.push(anodizedMat, gripMat, steelRingMat, this.batteryRingMat, this.lensMat);

    // Oriented pointing along -Z (camera forward)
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

    this.geometries.push(barrelGeo, gripGeo, headGeo, bezelGeo, ringGeo, lensGeo, switchGeo);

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

    this.body.add(barrel, grip, head, bezel, batteryRing, lens, this.switchMesh);
    // Hand offset relative to camera center (bottom-right tactical grip)
    this.body.position.set(0.22, -0.18, -0.34);
    this.body.rotation.set(0.04, 0.06, -0.06);
  }

  /**
   * Syncs viewmodel with interpolated camera pose, spring-damped look sway, and diegetic battery LED.
   */
  update(
    dt: number,
    elapsedTime: number,
    camera: THREE.PerspectiveCamera,
    opts: {
      visible: boolean;
      flashlightOn: boolean;
      intensity: number;
      batteryPercent: number;
      strobeActive?: boolean;
      moveSpeed: number;
      crouching: boolean;
      reducedMotion: boolean;
    },
  ): void {
    this.root.visible = opts.visible;
    if (!opts.visible) return;

    if (opts.flashlightOn !== this.lastOnState) {
      this.clickRecoil = 1.0;
      this.lastOnState = opts.flashlightOn;
    }
    this.clickRecoil = Math.max(0, this.clickRecoil - dt * 7.5);

    // Attach to camera transform
    this.root.position.copy(camera.position);
    this.root.quaternion.copy(camera.quaternion);

    // Compute spring-damped rotational inertia from camera yaw/pitch velocity
    const curYaw = camera.rotation.y;
    const curPitch = camera.rotation.x;
    let dYaw = curYaw - this.prevYaw;
    if (dYaw > Math.PI) dYaw -= Math.PI * 2;
    if (dYaw < -Math.PI) dYaw += Math.PI * 2;
    const dPitch = curPitch - this.prevPitch;
    this.prevYaw = curYaw;
    this.prevPitch = curPitch;

    if (!opts.reducedMotion) {
      this.swayYaw += (Math.max(-0.14, Math.min(0.14, dYaw * 1.8)) - this.swayYaw) * Math.min(1, dt * 11);
      this.swayPitch +=
        (Math.max(-0.1, Math.min(0.1, dPitch * 1.8)) - this.swayPitch) * Math.min(1, dt * 11);
      if (opts.moveSpeed > 0.2) {
        this.walkPhase += dt * (opts.moveSpeed > 4.2 ? 12.5 : opts.crouching ? 6.5 : 9.0);
      }
    } else {
      this.swayYaw = 0;
      this.swayPitch = 0;
    }

    const bobX = opts.reducedMotion ? 0 : Math.cos(this.walkPhase * 0.5) * 0.011 * Math.min(1, opts.moveSpeed / 3.5);
    const bobY = opts.reducedMotion ? 0 : Math.abs(Math.sin(this.walkPhase * 0.5)) * 0.014 * Math.min(1, opts.moveSpeed / 3.5);
    const breathY = opts.reducedMotion ? 0 : Math.sin(elapsedTime * 1.7) * 0.003;
    const crouchDrop = opts.crouching ? -0.025 : 0;

    this.body.position.set(
      0.22 - this.swayYaw * 0.16 + bobX,
      -0.185 + crouchDrop + this.swayPitch * 0.12 - bobY + breathY - this.clickRecoil * 0.008,
      -0.34 + this.clickRecoil * 0.015,
    );
    this.body.rotation.set(
      0.04 + this.swayPitch * 0.65 - this.clickRecoil * 0.07,
      0.07 + this.swayYaw * 0.85,
      -0.06 - this.swayYaw * 0.45,
    );
    this.switchMesh.position.y = opts.flashlightOn ? 0.023 : 0.027;

    // Diegetic Battery Ring LED color & glow
    if (opts.strobeActive) {
      this.batteryRingMat.color.setHex(0x67e8f9);
      this.batteryRingMat.emissive.setHex(0x22d3ee);
      this.batteryRingMat.emissiveIntensity = 4.2;
    } else if (opts.batteryPercent > 45) {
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

    // Lens glow
    this.lensMat.emissiveIntensity = opts.flashlightOn
      ? (opts.strobeActive ? 5.5 : 2.8) * Math.max(0.1, opts.intensity)
      : 0.05;

    this.root.updateMatrixWorld(true);
  }

  /** Returns the world-space tip position and forward direction for anchoring the volumetric beam. */
  getBeamAnchor(): { position: THREE.Vector3; direction: THREE.Vector3 } {
    this.barrelWorldPos.set(0, 0, -0.17);
    this.body.localToWorld(this.barrelWorldPos);

    this.barrelWorldDir.set(0, 0, -1).transformDirection(this.body.matrixWorld).normalize();
    return { position: this.barrelWorldPos, direction: this.barrelWorldDir };
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
