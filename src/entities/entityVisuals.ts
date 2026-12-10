import * as THREE from 'three';
import type { LightEaterSnapshot } from './lightEater';
import type { LurkerSnapshot } from './lurker';
import type { MimicSnapshot } from './mimic';

/**
 * Procedural visual for the Lurker (low-slung crouched ambusher with violet eyes).
 */
export class LurkerVisual {
  readonly group = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly legs: THREE.Mesh[] = [];
  private readonly eyeMat: THREE.MeshStandardMaterial;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  constructor() {
    this.group.name = 'LurkerVisual';
    this.group.add(this.body);

    const skinMat = new THREE.MeshStandardMaterial({
      color: 0x1a1523,
      roughness: 0.8,
      metalness: 0.15,
    });
    this.eyeMat = new THREE.MeshStandardMaterial({
      color: 0xc084fc,
      emissive: 0xa855f7,
      emissiveIntensity: 2.0,
    });
    this.materials.push(skinMat, this.eyeMat);

    const torsoGeo = new THREE.BoxGeometry(0.54, 0.42, 0.72);
    const headGeo = new THREE.BoxGeometry(0.32, 0.28, 0.34);
    const legGeo = new THREE.BoxGeometry(0.14, 0.55, 0.14);
    const eyeGeo = new THREE.BoxGeometry(0.06, 0.04, 0.04);
    this.geometries.push(torsoGeo, headGeo, legGeo, eyeGeo);

    const torso = new THREE.Mesh(torsoGeo, skinMat);
    torso.position.set(0, 0.58, 0);
    torso.castShadow = true;

    const head = new THREE.Mesh(headGeo, skinMat);
    head.position.set(0, 0.76, -0.44);
    head.castShadow = true;

    const offsets: [number, number][] = [
      [-0.24, -0.26],
      [0.24, -0.26],
      [-0.24, 0.26],
      [0.24, 0.26],
    ];
    for (const [lx, lz] of offsets) {
      const leg = new THREE.Mesh(legGeo, skinMat);
      leg.position.set(lx, 0.28, lz);
      leg.castShadow = true;
      this.legs.push(leg);
      this.body.add(leg);
    }

    const leftEye = new THREE.Mesh(eyeGeo, this.eyeMat);
    leftEye.position.set(-0.08, 0.78, -0.61);
    const rightEye = new THREE.Mesh(eyeGeo, this.eyeMat);
    rightEye.position.set(0.08, 0.78, -0.61);

    this.body.add(torso, head, leftEye, rightEye);
  }

  sync(snap: LurkerSnapshot, elapsed: number): void {
    this.group.position.set(snap.x, snap.y, snap.z);
    this.group.rotation.y = snap.yaw;

    if (snap.state === 'frozen') {
      this.body.position.set(Math.sin(snap.stutterPhase) * 0.025, 0, 0);
      this.eyeMat.color.setHex(0xe9d5ff);
      this.eyeMat.emissiveIntensity = 0.5 + Math.sin(snap.stutterPhase) * 0.35;
    } else if (snap.state === 'hunt' || snap.state === 'retreat') {
      const skitter = Math.sin(elapsed * 14);
      this.body.position.set(0, Math.abs(skitter) * 0.06, 0);
      this.legs.forEach((leg, idx) => {
        leg.rotation.x = (idx % 2 === 0 ? 1 : -1) * skitter * 0.55;
      });
      this.eyeMat.color.setHex(0xf43f5e);
      this.eyeMat.emissiveIntensity = 2.8;
    } else {
      this.body.position.set(0, -0.08, 0);
      for (const leg of this.legs) leg.rotation.x = 0;
      this.eyeMat.color.setHex(0xc084fc);
      this.eyeMat.emissiveIntensity = 1.2;
    }
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}

/**
 * Procedural visual for the Mimic: resembles a reinforced crate with subtle seam eyes.
 */
export class MimicVisual {
  readonly group = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly eyeMat: THREE.MeshStandardMaterial;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  constructor() {
    this.group.name = 'MimicVisual';
    this.group.add(this.body);

    const crateMat = new THREE.MeshStandardMaterial({
      color: 0x3b4453,
      roughness: 0.58,
      metalness: 0.32,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x252c37,
      roughness: 0.7,
      metalness: 0.4,
    });
    this.eyeMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.0,
    });
    this.materials.push(crateMat, trimMat, this.eyeMat);

    const boxGeo = new THREE.BoxGeometry(1.05, 1.05, 1.05);
    const lidGeo = new THREE.BoxGeometry(1.1, 0.12, 1.1);
    const eyeGeo = new THREE.BoxGeometry(0.08, 0.03, 0.04);
    this.geometries.push(boxGeo, lidGeo, eyeGeo);

    const base = new THREE.Mesh(boxGeo, crateMat);
    base.position.set(0, 0.525, 0);
    base.castShadow = true;
    base.receiveShadow = true;

    const lid = new THREE.Mesh(lidGeo, trimMat);
    lid.position.set(0, 1.08, 0);
    lid.castShadow = true;

    const leftEye = new THREE.Mesh(eyeGeo, this.eyeMat);
    leftEye.position.set(-0.18, 0.96, -0.53);
    const rightEye = new THREE.Mesh(eyeGeo, this.eyeMat);
    rightEye.position.set(0.18, 0.96, -0.53);

    this.body.add(base, lid, leftEye, rightEye);
  }

  sync(snap: MimicSnapshot, elapsed: number): void {
    this.group.position.set(snap.x, snap.y, snap.z);
    this.group.rotation.y = snap.yaw;

    if (snap.state === 'stalk') {
      // Subtle hopping/creaking when moving unobserved
      this.body.position.set(0, Math.abs(Math.sin(elapsed * 8)) * 0.08, 0);
      this.body.rotation.z = Math.sin(elapsed * 8) * 0.05;
      this.eyeMat.emissiveIntensity = 2.0;
    } else {
      this.body.position.set(0, 0, 0);
      this.body.rotation.z = 0;
      this.eyeMat.emissiveIntensity = snap.isObserved ? 0.15 : 0.0;
    }
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}

/**
 * Procedural visual for the Light-eater: hovering bio-electrical siphon with orbiting fins.
 */
export class LightEaterVisual {
  readonly group = new THREE.Group();
  private readonly coreGroup = new THREE.Group();
  private readonly coreMat: THREE.MeshStandardMaterial;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  constructor() {
    this.group.name = 'LightEaterVisual';
    this.group.add(this.coreGroup);

    const shellMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.35,
      metalness: 0.75,
    });
    this.coreMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 2.2,
    });
    this.materials.push(shellMat, this.coreMat);

    const coreGeo = new THREE.OctahedronGeometry(0.28, 0);
    const finGeo = new THREE.BoxGeometry(0.1, 0.75, 0.22);
    this.geometries.push(coreGeo, finGeo);

    const core = new THREE.Mesh(coreGeo, this.coreMat);
    core.position.set(0, 1.2, 0);
    this.coreGroup.add(core);

    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(finGeo, shellMat);
      const angle = (i * Math.PI) / 2;
      fin.position.set(Math.cos(angle) * 0.38, 1.2, Math.sin(angle) * 0.38);
      fin.rotation.y = -angle;
      fin.castShadow = true;
      this.coreGroup.add(fin);
    }
  }

  sync(snap: LightEaterSnapshot, elapsed: number): void {
    this.group.position.set(snap.x, snap.y, snap.z);
    this.coreGroup.rotation.y = elapsed * (snap.isDraining ? 4.5 : 1.8);
    this.coreGroup.position.y = Math.sin(elapsed * 3.2) * 0.1;

    if (snap.state === 'draining') {
      this.coreMat.color.setHex(0xfde047);
      this.coreMat.emissive.setHex(0xfacc15);
      this.coreMat.emissiveIntensity = 3.2;
    } else if (snap.state === 'lured') {
      this.coreMat.color.setHex(0x38bdf8);
      this.coreMat.emissive.setHex(0x0ea5e9);
      this.coreMat.emissiveIntensity = 2.8;
    } else {
      this.coreMat.color.setHex(0x22d3ee);
      this.coreMat.emissive.setHex(0x06b6d4);
      this.coreMat.emissiveIntensity = 1.6;
    }
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
