import * as THREE from 'three';
import { FacilityEnvironmentIbl } from '../lighting/environmentIbl';
import { REFLECTION_SKIP_LAYER } from '../lighting/wetFloorReflector';

export interface RenderStats {
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  lightCount: number;
  shadowLightCount: number;
}

/**
 * Owns the Three.js WebGLRenderer, Scene, PMREM IBL Environment, and main PerspectiveCamera.
 */
export class SceneManager {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  private readonly container: HTMLElement;
  private readonly ibl: FacilityEnvironmentIbl;
  private readonly fog: THREE.FogExp2;
  private readonly onResizeCallbacks = new Set<(w: number, h: number) => void>();

  private cachedLightCount = 0;
  private cachedShadowLightCount = 0;
  private lastSceneCalls = 0;
  private lastSceneTriangles = 0;
  private currentQuality: 'low' | 'medium' | 'high' = 'high';

  constructor(container: HTMLElement) {
    this.container = container;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x03050a);
    this.fog = new THREE.FogExp2(0x03060c, 0.044);
    this.scene.fog = this.fog;

    // Procedural Dark-Industrial PMREM IBL so metallic & glossy surfaces reflect realistically
    this.ibl = new FacilityEnvironmentIbl(this.renderer);
    this.scene.environment = this.ibl.envMap;
    this.scene.environmentIntensity = 0.56;

    const aspect = container.clientWidth / Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(72, aspect, 0.06, 120);
    this.camera.rotation.order = 'YXZ';
    // Main camera sees both layer 0 (world) and layer 1 (foreground gloved rig, tablet, dust)
    this.camera.layers.enable(REFLECTION_SKIP_LAYER);

    window.addEventListener('resize', this.handleResize);
  }

  get domElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  get quality(): 'low' | 'medium' | 'high' {
    return this.currentQuality;
  }

  get maxRoomShadowLights(): number {
    return this.currentQuality === 'high' ? 2 : this.currentQuality === 'medium' ? 1 : 0;
  }

  setQuality(quality: 'low' | 'medium' | 'high'): void {
    this.currentQuality = quality;
    const maxDpr = quality === 'low' ? 1 : quality === 'medium' ? 1.25 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, maxDpr));
    this.renderer.shadowMap.enabled = quality !== 'low';
  }

  /** Dynamically modulates IBL reflection intensity and atmospheric fog density with facility power. */
  syncAtmospherePower(dimFactor: number, isBlackout: boolean, cctvActive = false): void {
    this.scene.environmentIntensity = cctvActive
      ? 0.36
      : FacilityEnvironmentIbl.computeIntensity(dimFactor, isBlackout);
    this.fog.density = cctvActive ? 0.032 : isBlackout ? 0.062 : 0.042 + (1 - dimFactor) * 0.015;
  }

  /** Caches light and shadow-light counts so F3 avoids per-frame scene graph traversal. */
  refreshLightCounts(): void {
    let lightCount = 0;
    let shadowLightCount = 0;
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Light) {
        lightCount += 1;
        if (obj.castShadow) {
          shadowLightCount += 1;
        }
      }
    });
    this.cachedLightCount = lightCount;
    this.cachedShadowLightCount = shadowLightCount;
  }

  /** Captures render stats right after the 3D scene pass (before fullscreen PostFX quad). */
  recordSceneRenderStats(): void {
    const { render } = this.renderer.info;
    this.lastSceneCalls = render.calls;
    this.lastSceneTriangles = render.triangles;
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
    this.recordSceneRenderStats();
  }

  getRenderStats(): RenderStats {
    const { memory } = this.renderer.info;
    return {
      drawCalls: this.lastSceneCalls,
      triangles: this.lastSceneTriangles,
      geometries: memory.geometries,
      textures: memory.textures,
      lightCount: this.cachedLightCount,
      shadowLightCount: this.cachedShadowLightCount,
    };
  }

  onResize(cb: (width: number, height: number) => void): () => void {
    this.onResizeCallbacks.add(cb);
    return () => {
      this.onResizeCallbacks.delete(cb);
    };
  }

  dispose(): void {
    window.removeEventListener('resize', this.handleResize);
    this.onResizeCallbacks.clear();
    this.ibl.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private readonly handleResize = (): void => {
    const width = this.container.clientWidth;
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    for (const cb of this.onResizeCallbacks) {
      cb(width, height);
    }
  };
}
