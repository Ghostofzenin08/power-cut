import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

export interface PostProcessOptions {
  enabled: boolean;
  vignette: boolean;
  grain: boolean;
  chromaticAberration: boolean;
}

const HorrorCompositeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uTension: { value: 0 },
    uVignette: { value: 1 },
    uGrain: { value: 1 },
    uChromatic: { value: 1 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uTension;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uChromatic;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);

      vec3 col;
      if (uChromatic > 0.5) {
        float offset = (0.0012 + uTension * 0.0028) * dist;
        col.r = texture2D(tDiffuse, vUv + centered * offset).r;
        col.g = texture2D(tDiffuse, vUv).g;
        col.b = texture2D(tDiffuse, vUv - centered * offset).b;
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }

      if (uGrain > 0.5) {
        float noise = (rand(vUv + fract(uTime)) - 0.5) * (0.045 + uTension * 0.04);
        col += noise;
      }

      if (uVignette > 0.5) {
        float vig = smoothstep(0.9, 0.25, dist * (1.05 + uTension * 0.25));
        col *= mix(0.32, 1.0, vig);
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

/**
 * Lightweight single-ShaderPass post-processing stack (Vignette, Film Grain, Chromatic Aberration).
 */
export class PostProcessPipeline {
  private readonly composer: EffectComposer;
  private readonly pass: ShaderPass;
  private options: PostProcessOptions = {
    enabled: true,
    vignette: true,
    grain: true,
    chromaticAberration: true,
  };

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));
    this.pass = new ShaderPass(HorrorCompositeShader);
    this.composer.addPass(this.pass);
  }

  getOptions(): PostProcessOptions {
    return { ...this.options };
  }

  setOptions(next: Partial<PostProcessOptions>): void {
    this.options = { ...this.options, ...next };
    this.setUniform('uVignette', this.options.vignette ? 1 : 0);
    this.setUniform('uGrain', this.options.grain ? 1 : 0);
    this.setUniform('uChromatic', this.options.chromaticAberration ? 1 : 0);
  }

  toggleEnabled(): boolean {
    this.options.enabled = !this.options.enabled;
    return this.options.enabled;
  }

  isEnabled(): boolean {
    return this.options.enabled;
  }

  setSize(width: number, height: number): void {
    this.composer.setSize(width, height);
  }

  render(elapsedTime: number, tension: number, fallbackRender: () => void): void {
    if (!this.options.enabled) {
      fallbackRender();
      return;
    }
    this.setUniform('uTime', elapsedTime);
    this.setUniform('uTension', tension);
    this.composer.render();
  }

  private setUniform(name: string, value: number): void {
    const uniform = this.pass.uniforms[name];
    if (uniform) {
      uniform.value = value;
    }
  }

  dispose(): void {
    this.composer.dispose();
  }
}
