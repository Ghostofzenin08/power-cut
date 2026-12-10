import * as THREE from 'three';

export interface PostProcessOptions {
  enabled: boolean;
  vignette: boolean;
  grain: boolean;
  chromaticAberration: boolean;
  qualityScale?: number;
}

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform float uTime;
  uniform float uTension;
  uniform float uVignette;
  uniform float uGrain;
  uniform float uChromatic;
  varying vec2 vUv;

  float fastNoise(vec2 uv, float t) {
    vec3 p = fract(vec3(uv.xyx) * 0.1031 + t * 0.07);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  void main() {
    vec2 centered = vUv - 0.5;
    float distSq = dot(centered, centered);

    vec3 col;
    if (uChromatic > 0.5) {
      float offset = (0.001 + uTension * 0.0024) * distSq;
      col.r = texture2D(tDiffuse, vUv + centered * offset).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - centered * offset).b;
    } else {
      col = texture2D(tDiffuse, vUv).rgb;
    }

    if (uGrain > 0.5) {
      float noise = (fastNoise(vUv * 512.0, uTime) - 0.5) * (0.028 + uTension * 0.024);
      col += noise;
    }

    if (uVignette > 0.5) {
      float vig = smoothstep(0.68, 0.16, distSq * (1.35 + uTension * 0.35));
      col *= mix(0.45, 1.0, vig);
    }

    gl_FragColor = vec4(max(col, 0.0), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Lightweight single-render-target post-processing stack (Vignette, subtle Film Grain, Chromatic Aberration).
 * Records accurate 3D scene draw calls before running the fullscreen composite quad.
 */
export class PostProcessPipeline {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.Camera;
  private readonly renderTarget: THREE.WebGLRenderTarget;
  private readonly quadScene: THREE.Scene;
  private readonly quadCamera: THREE.OrthographicCamera;
  private readonly material: THREE.ShaderMaterial;
  private readonly quadGeometry: THREE.PlaneGeometry;

  private options: PostProcessOptions = {
    enabled: true,
    vignette: true,
    grain: true,
    chromaticAberration: true,
    qualityScale: 0.85,
  };

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;

    const size = new THREE.Vector2();
    renderer.getSize(size);
    const scale = this.options.qualityScale ?? 0.85;

    this.renderTarget = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(size.x * scale)),
      Math.max(1, Math.floor(size.y * scale)),
      {
        type: THREE.HalfFloatType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: true,
      },
    );

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: this.renderTarget.texture },
        uTime: { value: 0 },
        uTension: { value: 0 },
        uVignette: { value: 1 },
        uGrain: { value: 1 },
        uChromatic: { value: 1 },
      },
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      depthTest: false,
      depthWrite: false,
    });

    this.quadGeometry = new THREE.PlaneGeometry(2, 2);
    const quad = new THREE.Mesh(this.quadGeometry, this.material);
    this.quadScene = new THREE.Scene();
    this.quadScene.add(quad);
    this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  getOptions(): PostProcessOptions {
    return { ...this.options };
  }

  setOptions(next: Partial<PostProcessOptions>): void {
    this.options = { ...this.options, ...next };
    this.setUniform('uVignette', this.options.vignette ? 1 : 0);
    this.setUniform('uGrain', this.options.grain ? 1 : 0);
    this.setUniform('uChromatic', this.options.chromaticAberration ? 1 : 0);
    if (next.qualityScale !== undefined) {
      const size = new THREE.Vector2();
      this.renderer.getSize(size);
      this.setSize(size.x, size.y);
    }
  }

  toggleEnabled(): boolean {
    this.options.enabled = !this.options.enabled;
    return this.options.enabled;
  }

  isEnabled(): boolean {
    return this.options.enabled;
  }

  setSize(width: number, height: number): void {
    const scale = this.options.qualityScale ?? 0.85;
    this.renderTarget.setSize(
      Math.max(1, Math.floor(width * scale)),
      Math.max(1, Math.floor(height * scale)),
    );
  }

  render(
    elapsedTime: number,
    tension: number,
    onAfterScenePass: () => void,
    fallbackRender: () => void,
  ): void {
    if (!this.options.enabled) {
      fallbackRender();
      return;
    }

    this.renderer.setRenderTarget(this.renderTarget);
    this.renderer.render(this.scene, this.camera);
    onAfterScenePass();

    this.setUniform('uTime', elapsedTime);
    this.setUniform('uTension', tension);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.quadScene, this.quadCamera);
  }

  dispose(): void {
    this.renderTarget.dispose();
    this.material.dispose();
    this.quadGeometry.dispose();
  }

  private setUniform(name: string, value: number): void {
    const uniform = this.material.uniforms[name];
    if (uniform) {
      uniform.value = value;
    }
  }
}
