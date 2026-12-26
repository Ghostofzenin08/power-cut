import * as THREE from 'three';
import type { LightEaterSnapshot } from './lightEater';
import type { LurkerSnapshot } from './lurker';
import type { MimicSnapshot } from './mimic';

/**
 * Sculpted arachnid/quadruped biomechanical ambusher with 6 multi-jointed spindly legs,
 * twitching mandibles, and 4 glowing tapetum eyes.
 */
export class LurkerVisual {
  readonly group = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly legPivots: THREE.Group[] = [];
  private readonly mandibles: THREE.Mesh[] = [];
  private readonly eyeMat: THREE.MeshStandardMaterial;
  private readonly shellMat: THREE.MeshStandardMaterial;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  constructor() {
    this.group.name = 'LurkerVisual';
    this.group.add(this.body);

    this.shellMat = new THREE.MeshStandardMaterial({
      color: 0x161121,
      roughness: 0.34,
      metalness: 0.42,
      emissive: 0x000000,
      emissiveIntensity: 0,
    });
    const limbMat = new THREE.MeshStandardMaterial({
      color: 0x221b30,
      roughness: 0.48,
      metalness: 0.36,
    });
    this.eyeMat = new THREE.MeshStandardMaterial({
      color: 0xd8b4fe,
      emissive: 0xa855f7,
      emissiveIntensity: 3.2,
    });
    this.materials.push(this.shellMat, limbMat, this.eyeMat);

    // Segmented chitinous abdomen + thorax + predator head
    const abdomenGeo = new THREE.SphereGeometry(0.32, 12, 10);
    abdomenGeo.scale(0.9, 0.72, 1.35);
    const thoraxGeo = new THREE.CapsuleGeometry(0.18, 0.34, 6, 10);
    thoraxGeo.rotateX(Math.PI / 2);
    const headGeo = new THREE.ConeGeometry(0.19, 0.32, 8);
    headGeo.rotateX(-Math.PI / 2);
    const femurGeo = new THREE.CapsuleGeometry(0.036, 0.44, 5, 8);
    femurGeo.translate(0, 0.22, 0);
    const tibiaGeo = new THREE.CapsuleGeometry(0.025, 0.62, 5, 8);
    tibiaGeo.translate(0, -0.31, 0);
    const mandibleGeo = new THREE.ConeGeometry(0.032, 0.22, 6);
    mandibleGeo.rotateX(-Math.PI / 2);
    const eyeGeo = new THREE.SphereGeometry(0.024, 8, 8);
    this.geometries.push(
      abdomenGeo,
      thoraxGeo,
      headGeo,
      femurGeo,
      tibiaGeo,
      mandibleGeo,
      eyeGeo,
    );

    const abdomen = new THREE.Mesh(abdomenGeo, this.shellMat);
    abdomen.position.set(0, 0.54, 0.32);
    abdomen.castShadow = true;

    const thorax = new THREE.Mesh(thoraxGeo, this.shellMat);
    thorax.position.set(0, 0.56, -0.1);
    thorax.castShadow = true;

    const head = new THREE.Mesh(headGeo, this.shellMat);
    head.position.set(0, 0.6, -0.44);
    head.castShadow = true;

    // 6 articulated arachnid legs
    const legAnchors: [number, number, number][] = [
      [-1, -0.22, 0.35],
      [1, -0.22, 0.35],
      [-1, 0.04, 0.0],
      [1, 0.04, 0.0],
      [-1, 0.28, -0.35],
      [1, 0.28, -0.35],
    ];
    for (const [side, lz, yawBias] of legAnchors) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.2, 0.52, lz);
      pivot.rotation.y = side * yawBias;

      const femur = new THREE.Mesh(femurGeo, limbMat);
      femur.rotation.z = -side * 0.95;
      femur.castShadow = true;

      const knee = new THREE.Group();
      knee.position.set(side * 0.36, 0.24, 0);
      const tibia = new THREE.Mesh(tibiaGeo, limbMat);
      tibia.rotation.z = side * 0.22;
      tibia.castShadow = true;

      knee.add(tibia);
      pivot.add(femur, knee);
      this.legPivots.push(pivot);
      this.body.add(pivot);
    }

    // Clicking twin mandibles
    for (const side of [-1, 1]) {
      const m = new THREE.Mesh(mandibleGeo, limbMat);
      m.position.set(side * 0.09, 0.52, -0.56);
      m.rotation.y = side * 0.24;
      this.mandibles.push(m);
      this.body.add(m);
    }

    // 4-eye arachnid cluster
    const eyeOffsets: [number, number, number][] = [
      [-0.065, 0.65, -0.54],
      [0.065, 0.65, -0.54],
      [-0.11, 0.61, -0.48],
      [0.11, 0.61, -0.48],
    ];
    for (const [ex, ey, ez] of eyeOffsets) {
      const eye = new THREE.Mesh(eyeGeo, this.eyeMat);
      eye.position.set(ex, ey, ez);
      this.body.add(eye);
    }

    this.body.add(abdomen, thorax, head);
  }

  sync(snap: LurkerSnapshot, elapsed: number): void {
    const ceilFrac = snap.ceilingFraction ?? 0;
    this.group.position.set(snap.x, snap.y + ceilFrac * 3.12, snap.z);
    this.group.rotation.y = snap.yaw;
    this.body.rotation.z = Math.PI * ceilFrac;

    if (snap.state === 'frozen') {
      this.body.position.set(Math.sin(snap.stutterPhase) * 0.026, 0, 0);
      this.eyeMat.color.setHex(0xe0f2fe);
      this.eyeMat.emissive.setHex(0x60a5fa);
      this.eyeMat.emissiveIntensity = 1.4 + Math.sin(snap.stutterPhase) * 0.7;
      this.shellMat.emissive.setHex(0x1d4ed8);
      this.shellMat.emissiveIntensity = 0.55;
    } else if (snap.state === 'hunt' || snap.state === 'retreat') {
      const skitter = Math.sin(elapsed * 16.5);
      this.body.position.set(0, Math.abs(skitter) * 0.065, 0);
      this.legPivots.forEach((pivot, idx) => {
        pivot.rotation.x = (idx % 2 === 0 ? 1 : -1) * skitter * 0.42;
      });
      this.mandibles.forEach((m, i) => {
        m.rotation.y = (i === 0 ? -1 : 1) * (0.2 + Math.abs(Math.sin(elapsed * 18)) * 0.25);
      });
      this.eyeMat.color.setHex(0xfb7185);
      this.eyeMat.emissive.setHex(0xf43f5e);
      this.eyeMat.emissiveIntensity = 4.2;
      this.shellMat.emissive.setHex(0x000000);
      this.shellMat.emissiveIntensity = 0;
    } else {
      this.body.position.set(0, -0.06 + Math.sin(elapsed * 2.2) * 0.015, 0);
      for (const pivot of this.legPivots) pivot.rotation.x = 0;
      this.eyeMat.color.setHex(0xd8b4fe);
      this.eyeMat.emissive.setHex(0xa855f7);
      this.eyeMat.emissiveIntensity = 1.8;
      this.shellMat.emissive.setHex(0x000000);
      this.shellMat.emissiveIntensity = 0;
    }
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}

/**
 * Uncanny Mimic: matches the facility's reinforced SUPPLY-04 crate PBR material when disguised,
 * then silently cracks its lid open just enough for pale knotted fingers to grip the rim and
 * sunken pinprick eyes to peer out from the black gap.
 */
export class MimicVisual {
  readonly group = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly lidPivot = new THREE.Group();
  private readonly fingers: THREE.Group[] = [];
  private readonly eyeMat: THREE.MeshStandardMaterial;
  private readonly baseMesh: THREE.Mesh;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  constructor(sharedCrateMaterial?: THREE.MeshStandardMaterial) {
    this.group.name = 'MimicVisual';
    this.group.add(this.body);

    const fallbackCrateMat = new THREE.MeshStandardMaterial({
      color: 0x3b4453,
      roughness: 0.62,
      metalness: 0.34,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x1f2733,
      roughness: 0.55,
      metalness: 0.5,
    });
    const paleHandMat = new THREE.MeshStandardMaterial({
      color: 0x787166,
      roughness: 0.62,
      metalness: 0.08,
    });
    const gapVoidMat = new THREE.MeshStandardMaterial({
      color: 0x030305,
      roughness: 0.98,
      metalness: 0.0,
    });
    this.eyeMat = new THREE.MeshStandardMaterial({
      color: 0xf4ecd8,
      emissive: 0xd6bfa0,
      emissiveIntensity: 0.0,
    });
    this.materials.push(fallbackCrateMat, trimMat, paleHandMat, gapVoidMat, this.eyeMat);

    const boxGeo = new THREE.BoxGeometry(1.06, 1.0, 1.06);
    const lidGeo = new THREE.BoxGeometry(1.1, 0.12, 1.1);
    const voidGeo = new THREE.BoxGeometry(0.96, 0.22, 0.96);
    const eyeGeo = new THREE.SphereGeometry(0.018, 8, 8);
    const fingerSegGeo = new THREE.CapsuleGeometry(0.013, 0.11, 4, 6);
    const fingerTipGeo = new THREE.CapsuleGeometry(0.01, 0.08, 4, 6);
    this.geometries.push(boxGeo, lidGeo, voidGeo, eyeGeo, fingerSegGeo, fingerTipGeo);

    this.baseMesh = new THREE.Mesh(boxGeo, sharedCrateMaterial ?? fallbackCrateMat);
    this.baseMesh.position.set(0, 0.5, 0);
    this.baseMesh.castShadow = true;
    this.baseMesh.receiveShadow = true;

    const voidBox = new THREE.Mesh(voidGeo, gapVoidMat);
    voidBox.position.set(0, 0.94, 0);

    // Hinged lid pivoted at rear edge so it cracks open subtly toward the player
    this.lidPivot.position.set(0, 1.0, 0.54);
    const lid = new THREE.Mesh(lidGeo, trimMat);
    lid.position.set(0, 0.06, -0.54);
    lid.castShadow = true;
    this.lidPivot.add(lid);

    // Pinprick pale eyes recessed deep under lid seam
    const leftEye = new THREE.Mesh(eyeGeo, this.eyeMat);
    leftEye.position.set(-0.16, 0.965, -0.44);
    const rightEye = new THREE.Mesh(eyeGeo, this.eyeMat);
    rightEye.position.set(0.16, 0.965, -0.44);

    // Two sets of 4 pale knotted fingers gripping over the front rim from inside the crate
    const fingerOffsets = [-0.36, -0.31, -0.26, -0.21, 0.21, 0.26, 0.31, 0.36];
    for (let i = 0; i < fingerOffsets.length; i++) {
      const fx = fingerOffsets[i] ?? 0;
      const fGroup = new THREE.Group();
      fGroup.position.set(fx, 1.005, -0.53);

      const seg1 = new THREE.Mesh(fingerSegGeo, paleHandMat);
      seg1.rotation.x = Math.PI * 0.44;
      seg1.position.set(0, 0.01, -0.02);

      const seg2 = new THREE.Mesh(fingerTipGeo, paleHandMat);
      seg2.rotation.x = 0.22;
      seg2.position.set(0, -0.045, -0.055);

      fGroup.add(seg1, seg2);
      fGroup.visible = false;
      this.fingers.push(fGroup);
      this.body.add(fGroup);
    }

    this.body.add(this.baseMesh, voidBox, this.lidPivot, leftEye, rightEye);
  }

  /** Allows swapping in the level's exact procedural crate PBR material after level rebuild. */
  setSharedCrateMaterial(mat: THREE.MeshStandardMaterial): void {
    this.baseMesh.material = mat;
  }

  sync(snap: MimicSnapshot, elapsed: number): void {
    this.group.position.set(snap.x, snap.y, snap.z);
    this.group.rotation.y = snap.yaw;

    if (snap.state === 'stalk') {
      const slide = Math.abs(Math.sin(elapsed * 7.5));
      this.body.position.set(0, slide * 0.045, 0);
      this.body.rotation.z = Math.sin(elapsed * 7.5) * 0.035;
      this.lidPivot.rotation.x = 0.2 + slide * 0.09;
      this.eyeMat.emissiveIntensity = 1.9;
      this.fingers.forEach((f, i) => {
        f.visible = true;
        f.rotation.x = Math.sin(elapsed * 9 + i * 0.8) * 0.14;
      });
    } else {
      this.body.position.set(0, 0, 0);
      this.body.rotation.z = 0;
      // Barely-perceptible tell when observed: lid sits slightly ajar with fingers barely tucked
      this.lidPivot.rotation.x = snap.isObserved ? 0.048 : 0;
      this.eyeMat.emissiveIntensity = snap.isObserved ? 0.22 : 0.0;
      for (const f of this.fingers) {
        f.visible = snap.isObserved;
        f.rotation.x = 0.28;
      }
    }
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}

/**
 * Floating biomechanical Tesla siphon with counter-rotating obsidian/copper gyroscopic rings,
 * pulsing plasma core, and animated jagged electrical drain lightning bolts.
 */
export class LightEaterVisual {
  readonly group = new THREE.Group();
  private readonly coreGroup = new THREE.Group();
  private readonly outerRing: THREE.Mesh;
  private readonly innerRing: THREE.Mesh;
  private readonly coreMat: THREE.MeshStandardMaterial;
  private readonly arcLine: THREE.Line;
  private readonly arcPositions: Float32Array;
  private readonly arcMat: THREE.LineBasicMaterial;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  constructor() {
    this.group.name = 'LightEaterVisual';
    this.group.add(this.coreGroup);

    const obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x0c1322,
      roughness: 0.24,
      metalness: 0.86,
    });
    const copperMat = new THREE.MeshStandardMaterial({
      color: 0xc2651c,
      roughness: 0.3,
      metalness: 0.88,
    });
    this.coreMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 3.2,
      roughness: 0.15,
    });
    this.arcMat = new THREE.LineBasicMaterial({ color: 0xfef08a });
    this.materials.push(obsidianMat, copperMat, this.coreMat, this.arcMat);

    const coreGeo = new THREE.IcosahedronGeometry(0.24, 1);
    const outerRingGeo = new THREE.TorusGeometry(0.46, 0.032, 8, 24);
    const innerRingGeo = new THREE.TorusGeometry(0.35, 0.025, 8, 20);
    const prongGeo = new THREE.ConeGeometry(0.055, 0.56, 6);
    this.geometries.push(coreGeo, outerRingGeo, innerRingGeo, prongGeo);

    const core = new THREE.Mesh(coreGeo, this.coreMat);
    core.position.set(0, 1.35, 0);

    this.outerRing = new THREE.Mesh(outerRingGeo, obsidianMat);
    this.outerRing.position.set(0, 1.35, 0);

    this.innerRing = new THREE.Mesh(innerRingGeo, copperMat);
    this.innerRing.position.set(0, 1.35, 0);
    this.innerRing.rotation.x = Math.PI / 3;

    this.coreGroup.add(core, this.outerRing, this.innerRing);

    for (let i = 0; i < 4; i++) {
      const prong = new THREE.Mesh(prongGeo, obsidianMat);
      const angle = (i * Math.PI) / 2;
      prong.position.set(Math.cos(angle) * 0.42, 1.25, Math.sin(angle) * 0.42);
      prong.rotation.x = Math.PI;
      prong.castShadow = true;
      this.coreGroup.add(prong);
    }

    // Real-time jagged lightning bolt reaching from siphon core up toward the overhead room fixture
    const segs = 12;
    this.arcPositions = new Float32Array(segs * 3);
    const arcGeo = new THREE.BufferGeometry();
    arcGeo.setAttribute('position', new THREE.BufferAttribute(this.arcPositions, 3));
    this.geometries.push(arcGeo);
    this.arcLine = new THREE.Line(arcGeo, this.arcMat);
    this.arcLine.visible = false;
    this.group.add(this.arcLine);
  }

  sync(snap: LightEaterSnapshot, elapsed: number): void {
    this.group.position.set(snap.x, snap.y, snap.z);
    const spin = snap.isDraining ? 5.2 : 2.1;
    this.coreGroup.position.y = Math.sin(elapsed * 3.4) * 0.11;
    this.outerRing.rotation.y = elapsed * spin;
    this.outerRing.rotation.x = elapsed * spin * 0.45;
    this.innerRing.rotation.y = -elapsed * spin * 1.35;
    this.innerRing.rotation.z = elapsed * spin * 0.7;

    if (snap.state === 'draining') {
      this.coreMat.color.setHex(0xfef08a);
      this.coreMat.emissive.setHex(0xfacc15);
      this.coreMat.emissiveIntensity = 4.6 + Math.sin(elapsed * 24) * 0.9;
      this.arcLine.visible = true;
      this.updateLightningArc(elapsed);
    } else if (snap.state === 'lured') {
      this.coreMat.color.setHex(0x67e8f9);
      this.coreMat.emissive.setHex(0x0ea5e9);
      this.coreMat.emissiveIntensity = 3.8;
      this.arcLine.visible = false;
    } else {
      this.coreMat.color.setHex(0x22d3ee);
      this.coreMat.emissive.setHex(0x06b6d4);
      this.coreMat.emissiveIntensity = 2.4;
      this.arcLine.visible = false;
    }
  }

  private updateLightningArc(elapsed: number): void {
    const segs = this.arcPositions.length / 3;
    const startY = 1.45 + this.coreGroup.position.y;
    const endY = 3.3;
    for (let i = 0; i < segs; i++) {
      const t = i / (segs - 1);
      const jitter = i === 0 || i === segs - 1 ? 0 : 0.24 * Math.sin(t * Math.PI);
      const phase = elapsed * 42 + i * 7.3;
      this.arcPositions[i * 3] = Math.sin(phase) * jitter;
      this.arcPositions[i * 3 + 1] = startY + (endY - startY) * t;
      this.arcPositions[i * 3 + 2] = Math.cos(phase * 1.3) * jitter;
    }
    const attr = this.arcLine.geometry.attributes['position'] as THREE.BufferAttribute;
    attr.needsUpdate = true;
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
