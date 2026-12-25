import * as THREE from 'three';
import { REFLECTION_SKIP_LAYER } from '../lighting/wetFloorReflector';
import { TabletTexture, type TabletSensorInput } from '../world/tabletTexture';

/**
 * Physical 3D ruggedized Wrist Blueprint Tablet raised in the player's left hand via [Tab].
 * Does not pause gameplay—entities continue stalking while you check facility power & motion pings.
 */
export class WristTablet {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly screenTex: TabletTexture;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private open = false;
  private progress = 0;

  constructor() {
    this.root.name = 'WristTablet';
    this.root.add(this.body);

    this.screenTex = new TabletTexture(512);

    const chassisMat = new THREE.MeshStandardMaterial({
      color: 0x161d27,
      roughness: 0.42,
      metalness: 0.78,
    });
    const bezelMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.35,
      metalness: 0.85,
    });
    const gloveMat = new THREE.MeshStandardMaterial({
      color: 0x0f141c,
      roughness: 0.72,
      metalness: 0.2,
    });
    const screenMat = new THREE.MeshStandardMaterial({
      map: this.screenTex.texture,
      emissiveMap: this.screenTex.texture,
      color: 0xffffff,
      emissive: 0x67e8f9,
      emissiveIntensity: 1.35,
      roughness: 0.15,
    });
    this.materials.push(chassisMat, bezelMat, gloveMat, screenMat);

    const chassisGeo = new THREE.BoxGeometry(0.24, 0.24, 0.018);
    const screenGeo = new THREE.PlaneGeometry(0.21, 0.21);
    const strapGeo = new THREE.CapsuleGeometry(0.04, 0.2, 6, 10);
    strapGeo.rotateX(Math.PI / 2);
    const ledGeo = new THREE.BoxGeometry(0.024, 0.008, 0.02);
    const ledMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    this.geometries.push(chassisGeo, screenGeo, strapGeo, ledGeo);
    this.materials.push(ledMat);

    const chassis = new THREE.Mesh(chassisGeo, chassisMat);
    const screen = new THREE.Mesh(screenGeo, screenMat);
    screen.position.z = 0.01;
    const led = new THREE.Mesh(ledGeo, ledMat);
    led.position.set(0.085, 0.112, 0.005);
    const forearm = new THREE.Mesh(strapGeo, gloveMat);
    forearm.position.set(-0.04, -0.2, 0.14);
    forearm.rotation.set(0.52, 0.2, 0);

    this.body.add(chassis, screen, led, forearm);
    this.root.traverse((obj) => {
      obj.layers.set(REFLECTION_SKIP_LAYER);
    });
    this.root.visible = false;
  }

  toggle(): boolean {
    this.open = !this.open;
    return this.open;
  }

  setOpen(value: boolean): void {
    this.open = value;
  }

  isOpen(): boolean {
    return this.open;
  }

  update(
    dt: number,
    camera: THREE.PerspectiveCamera,
    sensorInput: TabletSensorInput,
    allowVisible: boolean,
  ): void {
    const target = this.open && allowVisible ? 1 : 0;
    this.progress += (target - this.progress) * Math.min(1, dt * 11.5);
    if (this.progress < 0.01) {
      this.progress = 0;
      this.root.visible = false;
      return;
    }

    this.root.visible = true;
    this.root.position.copy(camera.position);
    this.root.quaternion.copy(camera.quaternion);

    // Cubic ease-out raise from bottom-left into comfortable glance view
    const ease = 1 - Math.pow(1 - this.progress, 3);
    this.body.position.set(
      -0.16 * ease - 0.28 * (1 - ease),
      -0.06 * ease - 0.38 * (1 - ease),
      -0.36 * ease - 0.25 * (1 - ease),
    );
    this.body.rotation.set(-0.08 * ease - 0.55 * (1 - ease), 0.24 * ease, -0.04 * ease);

    this.screenTex.update(sensorInput);
    this.root.updateMatrixWorld(true);
  }

  dispose(): void {
    this.screenTex.dispose();
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
