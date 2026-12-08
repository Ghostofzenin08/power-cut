import * as THREE from 'three';
import type { StalkerSnapshot } from './stalker';

/**
 * Procedural Three.js visual for the Stalker entity with a visible "frozen" stutter tell.
 */
export class StalkerVisual {
  readonly group: THREE.Group;
  private readonly bodyGroup: THREE.Group;
  private readonly eyeMat: THREE.MeshStandardMaterial;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'StalkerVisual';

    this.bodyGroup = new THREE.Group();
    this.group.add(this.bodyGroup);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x16181f,
      roughness: 0.75,
      metalness: 0.2,
    });
    this.eyeMat = new THREE.MeshStandardMaterial({
      color: 0xff3b30,
      emissive: 0xff2d20,
      emissiveIntensity: 2.2,
    });
    this.materials.push(bodyMat, this.eyeMat);

    // Legs
    const legGeo = new THREE.BoxGeometry(0.16, 0.9, 0.16);
    this.geometries.push(legGeo);
    const leftLeg = new THREE.Mesh(legGeo, bodyMat);
    leftLeg.position.set(-0.14, 0.45, 0);
    leftLeg.castShadow = true;
    const rightLeg = new THREE.Mesh(legGeo, bodyMat);
    rightLeg.position.set(0.14, 0.45, 0);
    rightLeg.castShadow = true;

    // Gaunt elongated torso
    const torsoGeo = new THREE.BoxGeometry(0.46, 0.85, 0.26);
    this.geometries.push(torsoGeo);
    const torso = new THREE.Mesh(torsoGeo, bodyMat);
    torso.position.set(0, 1.32, 0);
    torso.castShadow = true;

    // Long arms
    const armGeo = new THREE.BoxGeometry(0.12, 0.95, 0.12);
    this.geometries.push(armGeo);
    const leftArm = new THREE.Mesh(armGeo, bodyMat);
    leftArm.position.set(-0.31, 1.2, -0.06);
    leftArm.rotation.x = -0.25;
    leftArm.castShadow = true;
    const rightArm = new THREE.Mesh(armGeo, bodyMat);
    rightArm.position.set(0.31, 1.2, -0.06);
    rightArm.rotation.x = -0.25;
    rightArm.castShadow = true;

    // Hunched head
    const headGeo = new THREE.BoxGeometry(0.28, 0.34, 0.28);
    this.geometries.push(headGeo);
    const head = new THREE.Mesh(headGeo, bodyMat);
    head.position.set(0, 1.88, -0.08);
    head.castShadow = true;

    // Glowing eyes
    const eyeGeo = new THREE.BoxGeometry(0.05, 0.03, 0.04);
    this.geometries.push(eyeGeo);
    const leftEye = new THREE.Mesh(eyeGeo, this.eyeMat);
    leftEye.position.set(-0.07, 1.9, -0.22);
    const rightEye = new THREE.Mesh(eyeGeo, this.eyeMat);
    rightEye.position.set(0.07, 1.9, -0.22);

    this.bodyGroup.add(leftLeg, rightLeg, torso, leftArm, rightArm, head, leftEye, rightEye);
  }

  sync(snapshot: StalkerSnapshot, elapsedTime: number): void {
    this.group.position.set(snapshot.x, snapshot.y, snapshot.z);
    this.group.rotation.y = snapshot.yaw;

    if (snapshot.state === 'frozen') {
      // Visible frozen tell: high-frequency micro-stutter + pale stunned eyes
      const jitterX = Math.sin(snapshot.frozenStutterPhase) * 0.022;
      const jitterZ = Math.cos(snapshot.frozenStutterPhase * 1.3) * 0.022;
      this.bodyGroup.position.set(jitterX, 0, jitterZ);
      this.bodyGroup.rotation.x = -0.08;
      this.eyeMat.color.setHex(0x93c5fd);
      this.eyeMat.emissive.setHex(0x60a5fa);
      this.eyeMat.emissiveIntensity = 0.6 + Math.sin(snapshot.frozenStutterPhase * 0.5) * 0.35;
    } else if (snapshot.state === 'hunt') {
      // Predatory forward lean and subtle stalking sway
      this.bodyGroup.position.set(0, Math.abs(Math.sin(elapsedTime * 7)) * 0.04, 0);
      this.bodyGroup.rotation.x = 0.14;
      this.eyeMat.color.setHex(0xff3b30);
      this.eyeMat.emissive.setHex(0xff2d20);
      this.eyeMat.emissiveIntensity = 2.4;
    } else {
      this.bodyGroup.position.set(0, 0, 0);
      this.bodyGroup.rotation.x = 0;
      this.eyeMat.color.setHex(0xfbbf24);
      this.eyeMat.emissive.setHex(0xf59e0b);
      this.eyeMat.emissiveIntensity = 1.1;
    }
  }

  dispose(): void {
    for (const geo of this.geometries) geo.dispose();
    for (const mat of this.materials) mat.dispose();
  }
}
