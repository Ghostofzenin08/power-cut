import * as THREE from 'three';
import type { FlashlightBeam, LightStateManager } from './lightStateManager';
import type { NavGrid } from '../world/navGrid';

interface CellEntry {
  gx: number;
  gz: number;
  x: number;
  z: number;
}

/**
 * Single-draw-call InstancedMesh overlay visualizing lit vs. unlit NavGrid cells.
 * Toggleable with F4.
 */
export class LightDebugView {
  readonly mesh: THREE.InstancedMesh;
  private readonly geometry: THREE.PlaneGeometry;
  private readonly material: THREE.MeshBasicMaterial;
  private readonly cells: CellEntry[] = [];
  private readonly colorLitRoom = new THREE.Color(0x22c55e);
  private readonly colorLitFlash = new THREE.Color(0xfacc15);
  private readonly colorLitBoth = new THREE.Color(0x38bdf8);
  private readonly colorDark = new THREE.Color(0x4c0d18);
  private visible = false;

  constructor(navGrid: NavGrid) {
    for (let gz = 0; gz < navGrid.rows; gz++) {
      for (let gx = 0; gx < navGrid.cols; gx++) {
        const world = navGrid.gridToWorld(gx, gz);
        this.cells.push({ gx, gz, x: world.x, z: world.z });
      }
    }

    const tileSize = navGrid.cellSize * 0.84;
    this.geometry = new THREE.PlaneGeometry(tileSize, tileSize);
    this.material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });

    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, this.cells.length);
    this.mesh.name = 'LightDebugOverlay';
    this.mesh.visible = false;

    const dummy = new THREE.Object3D();
    dummy.rotation.x = -Math.PI / 2;

    this.cells.forEach((cell, idx) => {
      dummy.position.set(cell.x, 0.03, cell.z);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(idx, dummy.matrix);
      this.mesh.setColorAt(idx, this.colorDark);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  toggle(): boolean {
    this.visible = !this.visible;
    this.mesh.visible = this.visible;
    return this.visible;
  }

  isVisible(): boolean {
    return this.visible;
  }

  update(lightState: LightStateManager, navGrid: NavGrid, flashlightBeam?: FlashlightBeam): void {
    if (!this.visible) return;

    this.cells.forEach((cell, idx) => {
      if (!navGrid.isWalkable(cell.gx, cell.gz)) {
        this.mesh.setColorAt(idx, this.colorDark);
        return;
      }

      const result = lightState.queryPoint({ x: cell.x, y: 0.9, z: cell.z }, flashlightBeam);
      if (result.source === 'both') {
        this.mesh.setColorAt(idx, this.colorLitBoth);
      } else if (result.source === 'room') {
        this.mesh.setColorAt(idx, this.colorLitRoom);
      } else if (result.source === 'flashlight') {
        this.mesh.setColorAt(idx, this.colorLitFlash);
      } else {
        this.mesh.setColorAt(idx, this.colorDark);
      }
    });

    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
