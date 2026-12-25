import * as THREE from 'three';
import type { StalkerSnapshot } from './stalker';

/**
 * Sculpted nightmare-grade procedural Three.js rig for the Stalker entity:
 * emaciated skeletal silhouette, curved spine vertebrae, exposed ribcage,
 * 2-segment clawed arms, articulated stalk gait, unnatural twitching head-cock,
 * and crystalline frost-blue emissive glow when frozen in light.
 */
export class StalkerVisual {
  readonly group: THREE.Group;
  private readonly bodyGroup: THREE.Group;
  private readonly headGroup: THREE.Group;
  private readonly leftHip: THREE.Group;
  private readonly rightHip: THREE.Group;
  private readonly leftKnee: THREE.Group;
  private readonly rightKnee: THREE.Group;
  private readonly leftShoulder: THREE.Group;
  private readonly rightShoulder: THREE.Group;
  private readonly leftElbow: THREE.Group;
  private readonly rightElbow: THREE.Group;
  private readonly eyeMat: THREE.MeshStandardMaterial;
  private readonly veinMat: THREE.MeshStandardMaterial;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'StalkerVisual';

    this.bodyGroup = new THREE.Group();
    this.group.add(this.bodyGroup);

    const fleshMat = new THREE.MeshStandardMaterial({
      color: 0x101319,
      roughness: 0.44,
      metalness: 0.28,
    });
    const boneMat = new THREE.MeshStandardMaterial({
      color: 0x222834,
      roughness: 0.55,
      metalness: 0.35,
    });
    this.veinMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x000000,
      emissiveIntensity: 0,
      roughness: 0.32,
      metalness: 0.45,
    });
    this.eyeMat = new THREE.MeshStandardMaterial({
      color: 0xff453a,
      emissive: 0xff1e14,
      emissiveIntensity: 3.6,
    });
    this.materials.push(fleshMat, boneMat, this.veinMat, this.eyeMat);

    // Pelvis & emaciated curved torso
    const pelvisGeo = new THREE.CapsuleGeometry(0.14, 0.14, 6, 10);
    pelvisGeo.rotateZ(Math.PI / 2);
    const spineGeo = new THREE.CapsuleGeometry(0.095, 0.72, 8, 12);
    const chestGeo = new THREE.SphereGeometry(0.24, 12, 10);
    chestGeo.scale(1.0, 1.15, 0.68);
    const ribGeo = new THREE.TorusGeometry(0.19, 0.022, 6, 14, Math.PI * 1.45);
    const vertebraGeo = new THREE.ConeGeometry(0.045, 0.13, 6);
    this.geometries.push(pelvisGeo, spineGeo, chestGeo, ribGeo, vertebraGeo);

    const pelvis = new THREE.Mesh(pelvisGeo, fleshMat);
    pelvis.position.set(0, 0.96, 0);
    const spine = new THREE.Mesh(spineGeo, fleshMat);
    spine.position.set(0, 1.32, 0.04);
    spine.rotation.x = 0.18;
    spine.castShadow = true;

    const chest = new THREE.Mesh(chestGeo, fleshMat);
    chest.position.set(0, 1.56, -0.02);
    chest.castShadow = true;
    this.bodyGroup.add(pelvis, spine, chest);

    // Exposed glowing/frost-reactive ribcage & jagged dorsal spine ridge
    for (let i = 0; i < 4; i++) {
      const rib = new THREE.Mesh(ribGeo, this.veinMat);
      rib.position.set(0, 1.24 + i * 0.11, -0.02);
      rib.rotation.x = Math.PI / 2 + 0.15;
      rib.rotation.z = -Math.PI * 0.22;
      rib.scale.setScalar(0.82 + i * 0.08);
      this.bodyGroup.add(rib);

      const spike = new THREE.Mesh(vertebraGeo, boneMat);
      spike.position.set(0, 1.18 + i * 0.14, 0.14 + i * 0.01);
      spike.rotation.x = Math.PI * 0.44;
      this.bodyGroup.add(spike);
    }

    // 2-segment articulated legs (thigh + shin)
    const thighGeo = new THREE.CapsuleGeometry(0.068, 0.44, 6, 10);
    thighGeo.translate(0, -0.24, 0);
    const shinGeo = new THREE.CapsuleGeometry(0.05, 0.46, 6, 10);
    shinGeo.translate(0, -0.25, 0);
    this.geometries.push(thighGeo, shinGeo);

    const buildLeg = (side: number): { hip: THREE.Group; knee: THREE.Group } => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.15, 0.96, 0);
      const thigh = new THREE.Mesh(thighGeo, fleshMat);
      thigh.castShadow = true;
      const knee = new THREE.Group();
      knee.position.set(0, -0.46, 0);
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

    // 2-segment elongated arms ending in splayed razor claws
    const upperArmGeo = new THREE.CapsuleGeometry(0.052, 0.44, 6, 10);
    upperArmGeo.translate(0, -0.24, 0);
    const foreArmGeo = new THREE.CapsuleGeometry(0.04, 0.5, 6, 10);
    foreArmGeo.translate(0, -0.26, 0);
    const clawGeo = new THREE.ConeGeometry(0.015, 0.24, 5);
    clawGeo.rotateX(Math.PI);
    clawGeo.translate(0, -0.12, 0);
    this.geometries.push(upperArmGeo, foreArmGeo, clawGeo);

    const buildArm = (side: number): { shoulder: THREE.Group; elbow: THREE.Group } => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.27, 1.66, -0.02);
      const upper = new THREE.Mesh(upperArmGeo, fleshMat);
      upper.castShadow = true;
      const elbow = new THREE.Group();
      elbow.position.set(0, -0.46, 0);
      const fore = new THREE.Mesh(foreArmGeo, fleshMat);
      fore.castShadow = true;
      elbow.add(fore);

      for (let c = -1; c <= 1; c++) {
        const claw = new THREE.Mesh(clawGeo, boneMat);
        claw.position.set(c * 0.028, -0.5, -0.02);
        claw.rotation.z = c * 0.16;
        claw.rotation.x = -0.22;
        elbow.add(claw);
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

    // Hunched neck + sculpted cranium + recessed glowing HDR eyes + jaw ridge
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.78, -0.09);

    const neckGeo = new THREE.CylinderGeometry(0.065, 0.09, 0.18, 8);
    const skullGeo = new THREE.SphereGeometry(0.155, 14, 12);
    skullGeo.scale(0.86, 1.24, 1.08);
    const jawGeo = new THREE.CapsuleGeometry(0.068, 0.12, 6, 8);
    const eyeGeo = new THREE.SphereGeometry(0.024, 8, 8);
    eyeGeo.scale(1.3, 0.65, 0.8);
    this.geometries.push(neckGeo, skullGeo, jawGeo, eyeGeo);

    const neck = new THREE.Mesh(neckGeo, fleshMat);
    neck.rotation.x = 0.35;
    const skull = new THREE.Mesh(skullGeo, boneMat);
    skull.position.set(0, 0.16, -0.04);
    skull.castShadow = true;
    const jaw = new THREE.Mesh(jawGeo, fleshMat);
    jaw.position.set(0, 0.02, -0.09);
    jaw.rotation.x = -0.18;

    const leftEye = new THREE.Mesh(eyeGeo, this.eyeMat);
    leftEye.position.set(-0.056, 0.17, -0.185);
    const rightEye = new THREE.Mesh(eyeGeo, this.eyeMat);
    rightEye.position.set(0.056, 0.17, -0.185);

    this.headGroup.add(neck, skull, jaw, leftEye, rightEye);
    this.bodyGroup.add(this.headGroup);
  }

  sync(
    snapshot: StalkerSnapshot,
    elapsedTime: number,
    playerEyePos?: { x: number; y: number; z: number },
  ): void {
    this.group.position.set(snapshot.x, snapshot.y, snapshot.z);
    this.group.rotation.y = snapshot.yaw;

    // Subtle unnerving head tracking toward the player's eyes when hunting or frozen
    let trackYaw = 0;
    if (playerEyePos && (snapshot.state === 'hunt' || snapshot.state === 'frozen')) {
      const dx = playerEyePos.x - snapshot.x;
      const dz = playerEyePos.z - snapshot.z;
      const worldYawToPlayer = Math.atan2(-dx, -dz);
      let rel = ((worldYawToPlayer - snapshot.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (rel < -Math.PI) rel += Math.PI * 2;
      trackYaw = Math.max(-0.85, Math.min(0.85, rel));
    }
    this.headGroup.rotation.y = trackYaw;

    if (snapshot.state === 'frozen') {
      const jitterX = Math.sin(snapshot.frozenStutterPhase) * 0.024;
      const jitterZ = Math.cos(snapshot.frozenStutterPhase * 1.37) * 0.024;
      this.bodyGroup.position.set(jitterX, 0, jitterZ);
      this.bodyGroup.rotation.x = -0.06;
      this.headGroup.rotation.z = Math.sin(snapshot.frozenStutterPhase * 0.4) * 0.22;
      this.eyeMat.color.setHex(0x93c5fd);
      this.eyeMat.emissive.setHex(0x60a5fa);
      this.eyeMat.emissiveIntensity = 1.6 + Math.sin(snapshot.frozenStutterPhase * 0.6) * 0.85;
      this.veinMat.emissive.setHex(0x38bdf8);
      this.veinMat.emissiveIntensity = 1.25;
    } else if (snapshot.state === 'hunt' || snapshot.state === 'retreat') {
      const stride = Math.sin(elapsedTime * 8.6);
      this.bodyGroup.position.set(0, Math.abs(stride) * 0.045, 0);
      this.bodyGroup.rotation.x = 0.16;

      this.leftHip.rotation.x = stride * 0.48;
      this.rightHip.rotation.x = -stride * 0.48;
      this.leftKnee.rotation.x = Math.max(0, -stride) * 0.55;
      this.rightKnee.rotation.x = Math.max(0, stride) * 0.55;

      this.leftShoulder.rotation.x = -0.35 - stride * 0.4;
      this.rightShoulder.rotation.x = -0.35 + stride * 0.4;
      this.leftElbow.rotation.x = -0.45;
      this.rightElbow.rotation.x = -0.45;

      // Eerie predatory head tilt
      this.headGroup.rotation.z = Math.sin(elapsedTime * 2.4) * 0.24;
      this.headGroup.rotation.x = -0.15;

      this.eyeMat.color.setHex(0xff453a);
      this.eyeMat.emissive.setHex(0xff1e14);
      this.eyeMat.emissiveIntensity = 3.8;
      this.veinMat.emissive.setHex(0x450a0a);
      this.veinMat.emissiveIntensity = 0.25;
    } else {
      this.bodyGroup.position.set(0, Math.sin(elapsedTime * 1.8) * 0.015, 0);
      this.bodyGroup.rotation.x = 0.05;
      this.leftHip.rotation.x = 0;
      this.rightHip.rotation.x = 0;
      this.leftKnee.rotation.x = 0;
      this.rightKnee.rotation.x = 0;
      this.leftShoulder.rotation.x = -0.18;
      this.rightShoulder.rotation.x = -0.18;
      this.leftElbow.rotation.x = -0.25;
      this.rightElbow.rotation.x = -0.25;
      this.headGroup.rotation.z = Math.sin(elapsedTime * 1.2) * 0.1;
      this.eyeMat.color.setHex(0xfbbf24);
      this.eyeMat.emissive.setHex(0xf59e0b);
      this.eyeMat.emissiveIntensity = 1.6;
      this.veinMat.emissive.setHex(0x000000);
      this.veinMat.emissiveIntensity = 0;
    }
  }

  dispose(): void {
    for (const geo of this.geometries) geo.dispose();
    for (const mat of this.materials) mat.dispose();
  }
}
