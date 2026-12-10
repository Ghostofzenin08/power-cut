import * as THREE from 'three';
import type { StalkerSnapshot } from './stalker';

/**
 * Procedural Three.js visual for the Stalker entity with articulated gait and a visible "frozen" tell.
 */
export class StalkerVisual {
  readonly group: THREE.Group;
  private readonly bodyGroup: THREE.Group;
  private readonly leftLeg: THREE.Mesh;
  private readonly rightLeg: THREE.Mesh;
  private readonly leftArm: THREE.Mesh;
  private readonly rightArm: THREE.Mesh;
  private readonly eyeMat: THREE.MeshStandardMaterial;
  private readonly ribMat: THREE.MeshStandardMaterial;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'StalkerVisual';

    this.bodyGroup = new THREE.Group();
    this.group.add(this.bodyGroup);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x16181f,
      roughness: 0.72,
      metalness: 0.25,
    });
    this.ribMat = new THREE.MeshStandardMaterial({
      color: 0x262a36,
      emissive: 0x000000,
      emissiveIntensity: 0,
      roughness: 0.6,
    });
    this.eyeMat = new THREE.MeshStandardMaterial({
      color: 0xff3b30,
      emissive: 0xff2d20,
      emissiveIntensity: 2.2,
    });
    this.materials.push(bodyMat, this.ribMat, this.eyeMat);

    // Legs (pivoted around hip height)
    const legGeo = new THREE.BoxGeometry(0.16, 0.9, 0.16);
    legGeo.translate(0, -0.45, 0);
    this.geometries.push(legGeo);
    this.leftLeg = new THREE.Mesh(legGeo, bodyMat);
    this.leftLeg.position.set(-0.14, 0.9, 0);
    this.leftLeg.castShadow = true;
    this.rightLeg = new THREE.Mesh(legGeo, bodyMat);
    this.rightLeg.position.set(0.14, 0.9, 0);
    this.rightLeg.castShadow = true;

    // Gaunt elongated torso + ribcage accents
    const torsoGeo = new THREE.BoxGeometry(0.46, 0.85, 0.26);
    this.geometries.push(torsoGeo);
    const torso = new THREE.Mesh(torsoGeo, bodyMat);
    torso.position.set(0, 1.32, 0);
    torso.castShadow = true;

    const ribGeo = new THREE.BoxGeometry(0.5, 0.08, 0.28);
    this.geometries.push(ribGeo);
    for (let i = 0; i < 3; i++) {
      const rib = new THREE.Mesh(ribGeo, this.ribMat);
      rib.position.set(0, 1.16 + i * 0.16, 0);
      this.bodyGroup.add(rib);
    }

    // Long arms (pivoted at shoulders)
    const armGeo = new THREE.BoxGeometry(0.12, 0.95, 0.12);
    armGeo.translate(0, -0.45, 0);
    this.geometries.push(armGeo);
    this.leftArm = new THREE.Mesh(armGeo, bodyMat);
    this.leftArm.position.set(-0.31, 1.66, 0);
    this.leftArm.castShadow = true;
    this.rightArm = new THREE.Mesh(armGeo, bodyMat);
    this.rightArm.position.set(0.31, 1.66, 0);
    this.rightArm.castShadow = true;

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

    this.bodyGroup.add(
      this.leftLeg,
      this.rightLeg,
      torso,
      this.leftArm,
      this.rightArm,
      head,
      leftEye,
      rightEye,
    );
  }

  sync(snapshot: StalkerSnapshot, elapsedTime: number): void {
    this.group.position.set(snapshot.x, snapshot.y, snapshot.z);
    this.group.rotation.y = snapshot.yaw;

    if (snapshot.state === 'frozen') {
      const jitterX = Math.sin(snapshot.frozenStutterPhase) * 0.022;
      const jitterZ = Math.cos(snapshot.frozenStutterPhase * 1.3) * 0.022;
      this.bodyGroup.position.set(jitterX, 0, jitterZ);
      this.bodyGroup.rotation.x = -0.08;
      this.eyeMat.color.setHex(0x93c5fd);
      this.eyeMat.emissive.setHex(0x60a5fa);
      this.eyeMat.emissiveIntensity = 0.65 + Math.sin(snapshot.frozenStutterPhase * 0.5) * 0.3;
      this.ribMat.emissive.setHex(0x1d4ed8);
      this.ribMat.emissiveIntensity = 0.22;
    } else if (snapshot.state === 'hunt' || snapshot.state === 'retreat') {
      const stride = Math.sin(elapsedTime * 8.5);
      this.bodyGroup.position.set(0, Math.abs(stride) * 0.04, 0);
      this.bodyGroup.rotation.x = 0.14;
      this.leftLeg.rotation.x = stride * 0.45;
      this.rightLeg.rotation.x = -stride * 0.45;
      this.leftArm.rotation.x = -0.3 - stride * 0.35;
      this.rightArm.rotation.x = -0.3 + stride * 0.35;
      this.eyeMat.color.setHex(0xff3b30);
      this.eyeMat.emissive.setHex(0xff2d20);
      this.eyeMat.emissiveIntensity = 2.4;
      this.ribMat.emissive.setHex(0x000000);
      this.ribMat.emissiveIntensity = 0;
    } else {
      this.bodyGroup.position.set(0, 0, 0);
      this.bodyGroup.rotation.x = 0;
      this.leftLeg.rotation.x = 0;
      this.rightLeg.rotation.x = 0;
      this.leftArm.rotation.x = -0.2;
      this.rightArm.rotation.x = -0.2;
      this.eyeMat.color.setHex(0xfbbf24);
      this.eyeMat.emissive.setHex(0xf59e0b);
      this.eyeMat.emissiveIntensity = 1.1;
      this.ribMat.emissive.setHex(0x000000);
      this.ribMat.emissiveIntensity = 0;
    }
  }

  dispose(): void {
    for (const geo of this.geometries) geo.dispose();
    for (const mat of this.materials) mat.dispose();
  }
}
