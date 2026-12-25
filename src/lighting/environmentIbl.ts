import * as THREE from 'three';

/**
 * Generates a procedural dark-industrial PMREM environment map for realistic PBR specular
 * reflections on brushed steel, pipes, wet floor puddles, and biomechanical entities.
 */
export class FacilityEnvironmentIbl {
  readonly envMap: THREE.Texture;
  private readonly renderTarget: THREE.WebGLRenderTarget;

  constructor(renderer: THREE.WebGLRenderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x04070d);

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];

    const addPanel = (
      color: number,
      intensity: number,
      pos: [number, number, number],
      scale: [number, number, number],
      rot: [number, number, number] = [0, 0, 0],
    ): void => {
      const geo = new THREE.PlaneGeometry(1, 1);
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(intensity),
        side: THREE.DoubleSide,
      });
      geometries.push(geo);
      materials.push(mat);

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos[0], pos[1], pos[2]);
      mesh.scale.set(scale[0], scale[1], scale[2]);
      mesh.rotation.set(rot[0], rot[1], rot[2]);
      envScene.add(mesh);
    };

    // Cool overhead industrial fluorescent strips (crisp specular bands on ceilings/doors)
    addPanel(0x9bc4f2, 3.2, [0, 6, -2], [8, 1.1, 1], [Math.PI / 2, 0, 0]);
    addPanel(0x7ca8dc, 2.2, [-5, 6, 3], [5, 0.8, 1], [Math.PI / 2, 0, 0]);

    // Warm tungsten desk/generator industrial bounce on right/left flanks
    addPanel(0xf5a855, 2.0, [7, 2.2, 0], [4.5, 2.2, 1], [0, -Math.PI / 2, 0]);
    addPanel(0x3b82f6, 1.3, [-7, 2.4, -1], [4.5, 2.0, 1], [0, Math.PI / 2, 0]);

    // Subtle crimson emergency bulkhead bounce low near floor
    addPanel(0xdc2626, 0.9, [0, -2.5, -7], [6, 1.2, 1], [0, 0, 0]);
    addPanel(0x1e293b, 0.8, [0, -4.5, 0], [14, 14, 1], [-Math.PI / 2, 0, 0]);

    this.renderTarget = pmrem.fromScene(envScene, 0.045);
    this.envMap = this.renderTarget.texture;

    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    pmrem.dispose();
  }

  /**
   * Computes physically readable environment intensity from facility power state.
   */
  static computeIntensity(dimFactor: number, isBlackout: boolean): number {
    if (isBlackout) return 0.14;
    return 0.18 + Math.max(0, Math.min(1, dimFactor)) * 0.42;
  }

  dispose(): void {
    this.renderTarget.dispose();
  }
}
