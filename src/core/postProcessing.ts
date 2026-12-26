import * as THREE from 'three';

export interface PostProcessOptions {
  enabled: boolean;
  vignette: boolean;
  grain: boolean;
  chromaticAberration: boolean;
  bloom?: boolean;
  bloomStrength?: number;
  bloomThreshold?: number;
  ssao?: boolean;
  ssaoStrength?: number;
  qualityScale?: number;
}

export interface PostProcessFrameState {
  cctvMode?: boolean;
  cctvInterference?: number;
  glitch?: number;
  damageFlash?: number;
  flickerSafe?: boolean;
  bodycamMode?: boolean;
  micSpike?: number;
}

const FULLSCREEN_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Half-res Depth-Spiral Ambient Occlusion (zero extra scene pass; reads renderTarget.depthTexture)
const SSAO_FRAGMENT = /* glsl */ `
  uniform sampler2D tDepth;
  uniform vec2 uTexelSize;
  uniform float uNear;
  uniform float uFar;
  varying vec2 vUv;

  float linearizeDepth(float d) {
    float zNdc = d * 2.0 - 1.0;
    return (2.0 * uNear * uFar) / max(0.0001, (uFar + uNear - zNdc * (uFar - uNear)));
  }

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  void main() {
    float centerRaw = texture2D(tDepth, vUv).r;
    if (centerRaw >= 0.9999) {
      gl_FragColor = vec4(1.0);
      return;
    }

    float centerZ = linearizeDepth(centerRaw);
    // Keep foreground viewmodel clean from artificial haloing
    if (centerZ < 0.45) {
      gl_FragColor = vec4(1.0);
      return;
    }

    float radiusPx = clamp(24.0 / max(0.8, centerZ), 4.0, 26.0);
    float angleOffset = hash12(gl_FragCoord.xy) * 6.2831853;
    float occ = 0.0;

    for (int i = 0; i < 8; i++) {
      float fi = float(i);
      float ang = angleOffset + fi * 2.3999632; // Golden angle
      float rad = ((fi + 0.5) / 8.0) * radiusPx;
      vec2 sampleUv = clamp(vUv + vec2(cos(ang), sin(ang)) * rad * uTexelSize, 0.002, 0.998);
      float sampleZ = linearizeDepth(texture2D(tDepth, sampleUv).r);

      float dz = centerZ - sampleZ;
      if (dz > 0.035 && dz < 0.85) {
        float rangeFade = 1.0 - smoothstep(0.18, 0.85, dz);
        occ += rangeFade;
      }
    }

    float ao = clamp(1.0 - (occ / 8.0) * 0.82, 0.28, 1.0);
    gl_FragColor = vec4(ao, ao, ao, 1.0);
  }
`;

// Depth-aware 5-tap cross bilateral blur for crisp noise-free contact shadows
const SSAO_BLUR_FRAGMENT = /* glsl */ `
  uniform sampler2D tAo;
  uniform sampler2D tDepth;
  uniform vec2 uTexelSize;
  uniform float uNear;
  uniform float uFar;
  varying vec2 vUv;

  float linearizeDepth(float d) {
    float zNdc = d * 2.0 - 1.0;
    return (2.0 * uNear * uFar) / max(0.0001, (uFar + uNear - zNdc * (uFar - uNear)));
  }

  void main() {
    float centerZ = linearizeDepth(texture2D(tDepth, vUv).r);
    float sum = texture2D(tAo, vUv).r * 2.0;
    float wSum = 2.0;

    vec2 offs[4];
    offs[0] = vec2(-1.5, -0.5);
    offs[1] = vec2( 1.5,  0.5);
    offs[2] = vec2(-0.5,  1.5);
    offs[3] = vec2( 0.5, -1.5);

    for (int i = 0; i < 4; i++) {
      vec2 suv = clamp(vUv + offs[i] * uTexelSize, 0.002, 0.998);
      float sz = linearizeDepth(texture2D(tDepth, suv).r);
      float w = exp(-abs(sz - centerZ) * 4.5);
      sum += texture2D(tAo, suv).r * w;
      wSum += w;
    }

    float blurred = sum / max(0.001, wSum);
    gl_FragColor = vec4(blurred, blurred, blurred, 1.0);
  }
`;

// Soft-knee HDR bright-pass extraction
const BRIGHT_EXTRACT_FRAGMENT = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform float uThreshold;
  varying vec2 vUv;

  void main() {
    vec3 col = texture2D(tDiffuse, vUv).rgb;
    float luma = max(col.r, max(col.g, col.b));
    float knee = uThreshold * 0.35;
    float soft = clamp(luma - uThreshold + knee, 0.0, 2.0 * knee);
    soft = (soft * soft) / max(0.0001, 4.0 * knee);
    float contrib = max(soft, luma - uThreshold) / max(luma, 0.0001);
    gl_FragColor = vec4(col * max(contrib, 0.0), 1.0);
  }
`;

// Dual-Kawase 5-tap blur pass
const KAWASE_BLUR_FRAGMENT = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec2 uTexelSize;
  uniform float uOffset;
  varying vec2 vUv;

  void main() {
    vec2 off = uTexelSize * uOffset;
    vec3 sum = texture2D(tDiffuse, vUv).rgb * 4.0;
    sum += texture2D(tDiffuse, vUv + vec2(-off.x, -off.y)).rgb;
    sum += texture2D(tDiffuse, vUv + vec2( off.x, -off.y)).rgb;
    sum += texture2D(tDiffuse, vUv + vec2(-off.x,  off.y)).rgb;
    sum += texture2D(tDiffuse, vUv + vec2( off.x,  off.y)).rgb;
    gl_FragColor = vec4(sum * 0.125, 1.0);
  }
`;

// Final cinematic horror + SSAO + selective HDR bloom + luminance-weighted grain + CRT CCTV pass
const COMPOSITE_FRAGMENT = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform sampler2D tBloom;
  uniform sampler2D tAo;
  uniform float uTime;
  uniform float uTension;
  uniform float uVignette;
  uniform float uGrain;
  uniform float uChromatic;
  uniform float uBloomStrength;
  uniform float uSsaoStrength;
  uniform float uCctvMode;
  uniform float uCctvInterference;
  uniform float uGlitch;
  uniform float uDamageFlash;
  uniform float uFlickerSafe;
  uniform float uBodycamMode;
  uniform float uMicSpike;
  varying vec2 vUv;

  float fastNoise(vec2 uv, float t) {
    vec3 p = fract(vec3(uv.xyx) * 0.1031 + t * 0.073);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  vec2 barrelDistort(vec2 uv, float amount) {
    vec2 c = uv - 0.5;
    float r2 = dot(c, c);
    return c * (1.0 + amount * r2) + 0.5;
  }

  void main() {
    vec2 uv = vUv;

    if (uCctvMode > 0.5) {
      uv = barrelDistort(uv, 0.16);
      float barY = fract(uTime * 0.14);
      float barMask = smoothstep(0.035, 0.0, abs(uv.y - barY));
      float tear = (fastNoise(vec2(floor(uv.y * 120.0), floor(uTime * 24.0)), uTime) - 0.5);
      uv.x += tear * (0.002 + barMask * 0.006 + uCctvInterference * 0.022) * (1.0 - uFlickerSafe * 0.7);
    } else if (uBodycamMode > 0.5) {
      // Wide-angle chest/helmet bodycam optical barrel distortion & subtle lens breathing
      uv = barrelDistort(uv, 0.075);
      if (uMicSpike > 0.05 && uFlickerSafe < 0.5) {
        float micTear = (fastNoise(vec2(floor(uv.y * 90.0), floor(uTime * 30.0)), uTime) - 0.5);
        uv.x += micTear * 0.004 * uMicSpike;
      }
    }

    if (uGlitch > 0.01 && uFlickerSafe < 0.5) {
      float band = floor(uv.y * 42.0);
      float shift = (fastNoise(vec2(band, floor(uTime * 35.0)), uTime) - 0.5) * 0.035 * uGlitch;
      uv.x += shift;
    }

    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
      gl_FragColor = vec4(0.01, 0.02, 0.015, 1.0);
      return;
    }

    vec2 centered = uv - 0.5;
    float distSq = dot(centered, centered);

    vec3 col;
    if (uChromatic > 0.5 || uGlitch > 0.05 || uBodycamMode > 0.5) {
      float bodyCa = uBodycamMode > 0.5 ? (0.0018 + uMicSpike * 0.0028) : 0.0;
      float caBase = (uChromatic > 0.5 ? (0.0012 + uTension * 0.0032) : 0.0) + bodyCa + uGlitch * 0.012;
      float offset = caBase * (0.4 + distSq * 1.55);
      col.r = texture2D(tDiffuse, clamp(uv + centered * offset, 0.001, 0.999)).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, clamp(uv - centered * offset, 0.001, 0.999)).b;
    } else {
      col = texture2D(tDiffuse, uv).rgb;
    }

    // Apply half-res Depth-Spiral SSAO before additive bloom so glowing emissives pop cleanly
    if (uSsaoStrength > 0.01 && uCctvMode < 0.5) {
      float ao = texture2D(tAo, uv).r;
      col *= mix(1.0, ao, uSsaoStrength);
    }

    // Selective HDR Bloom blended in linear space prior to ACES Filmic tone mapping
    if (uBloomStrength > 0.001) {
      vec3 bloomCol = texture2D(tBloom, uv).rgb;
      col += bloomCol * uBloomStrength;
    }

    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    if (uCctvMode > 0.5) {
      float nv = pow(max(luma, 0.0), 0.85) * 1.25;
      vec3 phosphor = vec3(nv * 0.34, nv * 1.06, nv * 0.58) + col * vec3(0.12, 0.28, 0.16);
      float scanline = 0.91 + 0.09 * sin(uv.y * 720.0);
      float staticNoise = (fastNoise(uv * 420.0, uTime * 3.0) - 0.5) * (0.045 + uCctvInterference * 0.16);
      col = phosphor * scanline + staticNoise;
    } else {
      col = mix(col, vec3(luma), uTension * 0.24 + (uBodycamMode > 0.5 ? 0.14 : 0.0));
      vec3 shadowTint = uBodycamMode > 0.5 ? vec3(0.84, 0.92, 0.98) : vec3(0.90, 0.95, 1.05);
      vec3 highlightTint = uBodycamMode > 0.5 ? vec3(1.08, 1.04, 0.96) : vec3(1.04, 1.00, 0.94);
      col *= mix(shadowTint, highlightTint, smoothstep(0.05, 0.55, luma));

      if (uBodycamMode > 0.5) {
        // Gritty low-light CMOS sensor contrast crunch & faint digital micro-scanlines
        col = pow(max(col, 0.0), vec3(1.06));
        float cmosNoise = (fastNoise(uv * 320.0, floor(uTime * 18.0)) - 0.5) * (0.022 + (1.0 - smoothstep(0.0, 0.18, luma)) * 0.026);
        col += cmosNoise * (1.0 - uFlickerSafe * 0.55);
        float microLine = 0.975 + 0.025 * sin(uv.y * 540.0);
        col *= microLine;
      }
    }

    if (uGrain > 0.5 && uCctvMode < 0.5) {
      float grainWeight = mix(0.16, 1.0, smoothstep(0.012, 0.22, luma));
      float noise = (fastNoise(uv * 540.0, uTime) - 0.5) * (0.02 + uTension * 0.016) * grainWeight;
      col += noise;
    }

    if (uVignette > 0.5) {
      float heartbeat = uFlickerSafe > 0.5
        ? 0.0
        : pow(max(0.0, sin(uTime * (3.5 + uTension * 6.0))), 6.0) * uTension * 0.18;
      float vigRadius = 1.22 + uTension * 0.42 + heartbeat;
      float vig = smoothstep(0.76, 0.14, distSq * vigRadius);
      col *= mix(0.32, 1.0, vig);

      float edgeDanger = smoothstep(0.16, 0.65, distSq) * (max(0.0, uTension - 0.45) * 0.35 + uDamageFlash * 0.85);
      col += vec3(0.65, 0.04, 0.03) * edgeDanger;
    }

    gl_FragColor = vec4(max(col, 0.0), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Zero-dependency v3.0 HDR Post-Processing Pipeline:
 * - Linear HalfFloat HDR scene capture WITH native DepthTexture
 * - Half-resolution Depth-Spiral SSAO + depth-aware bilateral blur
 * - Soft-knee HDR threshold + 4-step Dual-Kawase Mip Bloom
 * - Luminance-weighted Kodak grain, filmic horror split-tone grading, tension pulse vignette
 * - Native GPU CRT barrel-distortion + scanlines + VHS interference for CCTV Surveillance
 */
export class PostProcessPipeline {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderTarget: THREE.WebGLRenderTarget;
  private readonly depthTexture: THREE.DepthTexture;
  private readonly ssaoRawTarget: THREE.WebGLRenderTarget;
  private readonly ssaoBlurTarget: THREE.WebGLRenderTarget;
  private readonly bloomTargets: THREE.WebGLRenderTarget[];
  private readonly quadScene: THREE.Scene;
  private readonly quadCamera: THREE.OrthographicCamera;
  private readonly quadMesh: THREE.Mesh;
  private readonly quadGeometry: THREE.PlaneGeometry;

  private readonly ssaoMat: THREE.ShaderMaterial;
  private readonly ssaoBlurMat: THREE.ShaderMaterial;
  private readonly brightMat: THREE.ShaderMaterial;
  private readonly kawaseMat: THREE.ShaderMaterial;
  private readonly compositeMat: THREE.ShaderMaterial;

  private options: PostProcessOptions = {
    enabled: true,
    vignette: true,
    grain: true,
    chromaticAberration: true,
    bloom: true,
    bloomStrength: 0.48,
    bloomThreshold: 1.05,
    ssao: true,
    ssaoStrength: 0.68,
    qualityScale: 0.9,
  };

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;

    const size = new THREE.Vector2();
    renderer.getSize(size);
    const scale = this.options.qualityScale ?? 0.9;
    const baseW = Math.max(1, Math.floor(size.x * scale));
    const baseH = Math.max(1, Math.floor(size.y * scale));
    const halfW = Math.max(1, baseW >> 1);
    const halfH = Math.max(1, baseH >> 1);

    const rtOpts: THREE.RenderTargetOptions = {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    };

    this.depthTexture = new THREE.DepthTexture(baseW, baseH, THREE.UnsignedIntType);
    this.depthTexture.format = THREE.DepthFormat;
    this.depthTexture.minFilter = THREE.NearestFilter;
    this.depthTexture.magFilter = THREE.NearestFilter;

    this.renderTarget = new THREE.WebGLRenderTarget(baseW, baseH, {
      ...rtOpts,
      depthBuffer: true,
      depthTexture: this.depthTexture,
    });

    this.ssaoRawTarget = new THREE.WebGLRenderTarget(halfW, halfH, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    });
    this.ssaoBlurTarget = new THREE.WebGLRenderTarget(halfW, halfH, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    });

    this.bloomTargets = [
      new THREE.WebGLRenderTarget(halfW, halfH, rtOpts),
      new THREE.WebGLRenderTarget(Math.max(1, baseW >> 2), Math.max(1, baseH >> 2), rtOpts),
      new THREE.WebGLRenderTarget(Math.max(1, baseW >> 3), Math.max(1, baseH >> 3), rtOpts),
      new THREE.WebGLRenderTarget(Math.max(1, baseW >> 2), Math.max(1, baseH >> 2), rtOpts),
      new THREE.WebGLRenderTarget(halfW, halfH, rtOpts),
    ];

    this.ssaoMat = new THREE.ShaderMaterial({
      uniforms: {
        tDepth: { value: this.depthTexture },
        uTexelSize: { value: new THREE.Vector2(1 / halfW, 1 / halfH) },
        uNear: { value: camera.near },
        uFar: { value: camera.far },
      },
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: SSAO_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });

    this.ssaoBlurMat = new THREE.ShaderMaterial({
      uniforms: {
        tAo: { value: this.ssaoRawTarget.texture },
        tDepth: { value: this.depthTexture },
        uTexelSize: { value: new THREE.Vector2(1 / halfW, 1 / halfH) },
        uNear: { value: camera.near },
        uFar: { value: camera.far },
      },
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: SSAO_BLUR_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });

    this.brightMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: this.renderTarget.texture },
        uThreshold: { value: this.options.bloomThreshold ?? 1.05 },
      },
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: BRIGHT_EXTRACT_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });

    this.kawaseMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / baseW, 1 / baseH) },
        uOffset: { value: 1.5 },
      },
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: KAWASE_BLUR_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });

    this.compositeMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: this.renderTarget.texture },
        tBloom: { value: this.bloomTargets[4]?.texture ?? this.renderTarget.texture },
        tAo: { value: this.ssaoBlurTarget.texture },
        uTime: { value: 0 },
        uTension: { value: 0 },
        uVignette: { value: 1 },
        uGrain: { value: 1 },
        uChromatic: { value: 1 },
        uBloomStrength: { value: this.options.bloomStrength ?? 0.48 },
        uSsaoStrength: { value: this.options.ssaoStrength ?? 0.68 },
        uCctvMode: { value: 0 },
        uCctvInterference: { value: 0 },
        uGlitch: { value: 0 },
        uDamageFlash: { value: 0 },
        uFlickerSafe: { value: 0 },
        uBodycamMode: { value: 1 },
        uMicSpike: { value: 0 },
      },
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: COMPOSITE_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });

    this.quadGeometry = new THREE.PlaneGeometry(2, 2);
    this.quadMesh = new THREE.Mesh(this.quadGeometry, this.compositeMat);
    this.quadScene = new THREE.Scene();
    this.quadScene.add(this.quadMesh);
    this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  getOptions(): PostProcessOptions {
    return { ...this.options };
  }

  setOptions(next: Partial<PostProcessOptions>): void {
    this.options = { ...this.options, ...next };
    this.setCompositeUniform('uVignette', this.options.vignette ? 1 : 0);
    this.setCompositeUniform('uGrain', this.options.grain ? 1 : 0);
    this.setCompositeUniform('uChromatic', this.options.chromaticAberration ? 1 : 0);
    this.setCompositeUniform(
      'uBloomStrength',
      this.options.bloom !== false ? (this.options.bloomStrength ?? 0.48) : 0,
    );
    this.setCompositeUniform(
      'uSsaoStrength',
      this.options.ssao !== false ? (this.options.ssaoStrength ?? 0.68) : 0,
    );
    const threshUniform = this.brightMat.uniforms['uThreshold'];
    if (threshUniform && next.bloomThreshold !== undefined) {
      threshUniform.value = next.bloomThreshold;
    }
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
    const scale = this.options.qualityScale ?? 0.9;
    const baseW = Math.max(1, Math.floor(width * scale));
    const baseH = Math.max(1, Math.floor(height * scale));
    const halfW = Math.max(1, baseW >> 1);
    const halfH = Math.max(1, baseH >> 1);

    this.renderTarget.setSize(baseW, baseH);
    this.ssaoRawTarget.setSize(halfW, halfH);
    this.ssaoBlurTarget.setSize(halfW, halfH);

    const ssaoTexel = this.ssaoMat.uniforms['uTexelSize'];
    const blurTexel = this.ssaoBlurMat.uniforms['uTexelSize'];
    if (ssaoTexel) (ssaoTexel.value as THREE.Vector2).set(1 / halfW, 1 / halfH);
    if (blurTexel) (blurTexel.value as THREE.Vector2).set(1 / halfW, 1 / halfH);

    const scales = [2, 4, 8, 4, 2];
    for (let i = 0; i < this.bloomTargets.length; i++) {
      const div = scales[i] ?? 2;
      this.bloomTargets[i]?.setSize(
        Math.max(1, Math.floor(baseW / div)),
        Math.max(1, Math.floor(baseH / div)),
      );
    }
  }

  render(
    elapsedTime: number,
    tension: number,
    onAfterScenePass: () => void,
    fallbackRender: () => void,
    frameState: PostProcessFrameState = {},
  ): void {
    if (!this.options.enabled) {
      fallbackRender();
      return;
    }

    // 1. Render linear HDR 3D scene + DepthTexture
    this.renderer.setRenderTarget(this.renderTarget);
    this.renderer.render(this.scene, this.camera);
    onAfterScenePass();

    // 2. Half-Res Depth-Spiral SSAO + Bilateral Blur (skipped on low quality or CCTV mode)
    const ssaoActive =
      this.options.ssao !== false &&
      (this.options.ssaoStrength ?? 0.68) > 0.01 &&
      !frameState.cctvMode;
    if (ssaoActive) {
      const nearU = this.ssaoMat.uniforms['uNear'];
      const farU = this.ssaoMat.uniforms['uFar'];
      if (nearU) nearU.value = this.camera.near;
      if (farU) farU.value = this.camera.far;
      const bNear = this.ssaoBlurMat.uniforms['uNear'];
      const bFar = this.ssaoBlurMat.uniforms['uFar'];
      if (bNear) bNear.value = this.camera.near;
      if (bFar) bFar.value = this.camera.far;

      this.quadMesh.material = this.ssaoMat;
      this.renderer.setRenderTarget(this.ssaoRawTarget);
      this.renderer.render(this.quadScene, this.quadCamera);

      this.quadMesh.material = this.ssaoBlurMat;
      this.renderer.setRenderTarget(this.ssaoBlurTarget);
      this.renderer.render(this.quadScene, this.quadCamera);
    }

    // 3. Dual-Kawase Selective HDR Bloom Pyramid
    const bloomActive = this.options.bloom !== false && (this.options.bloomStrength ?? 0.48) > 0.001;
    const [t0, t1, t2, t3, t4] = this.bloomTargets;
    if (bloomActive && t0 && t1 && t2 && t3 && t4) {
      this.quadMesh.material = this.brightMat;
      this.renderer.setRenderTarget(t0);
      this.renderer.render(this.quadScene, this.quadCamera);

      this.runKawasePass(t0, t1, 1.5);
      this.runKawasePass(t1, t2, 2.2);
      this.runKawasePass(t2, t3, 2.2);
      this.runKawasePass(t3, t4, 1.5);
    }

    // 4. Final Cinematic Composite + ACES Filmic Tone Mapping + sRGB output
    this.quadMesh.material = this.compositeMat;
    this.setCompositeUniform('uTime', elapsedTime);
    this.setCompositeUniform('uTension', tension);
    this.setCompositeUniform('uCctvMode', frameState.cctvMode ? 1 : 0);
    this.setCompositeUniform('uCctvInterference', frameState.cctvInterference ?? 0);
    this.setCompositeUniform('uGlitch', frameState.glitch ?? 0);
    this.setCompositeUniform('uDamageFlash', frameState.damageFlash ?? 0);
    this.setCompositeUniform('uFlickerSafe', frameState.flickerSafe ? 1 : 0);
    this.setCompositeUniform('uBodycamMode', frameState.bodycamMode ? 1 : 0);
    this.setCompositeUniform('uMicSpike', frameState.micSpike ?? 0);
    this.setCompositeUniform(
      'uBloomStrength',
      bloomActive ? (this.options.bloomStrength ?? 0.48) : 0,
    );
    this.setCompositeUniform(
      'uSsaoStrength',
      ssaoActive ? (this.options.ssaoStrength ?? 0.68) : 0,
    );

    this.renderer.setRenderTarget(null);
    this.renderer.render(this.quadScene, this.quadCamera);
  }

  dispose(): void {
    this.depthTexture.dispose();
    this.renderTarget.dispose();
    this.ssaoRawTarget.dispose();
    this.ssaoBlurTarget.dispose();
    for (const rt of this.bloomTargets) rt.dispose();
    this.ssaoMat.dispose();
    this.ssaoBlurMat.dispose();
    this.brightMat.dispose();
    this.kawaseMat.dispose();
    this.compositeMat.dispose();
    this.quadGeometry.dispose();
  }

  private runKawasePass(
    src: THREE.WebGLRenderTarget,
    dst: THREE.WebGLRenderTarget,
    offset: number,
  ): void {
    this.quadMesh.material = this.kawaseMat;
    const diff = this.kawaseMat.uniforms['tDiffuse'];
    const texel = this.kawaseMat.uniforms['uTexelSize'];
    const off = this.kawaseMat.uniforms['uOffset'];
    if (diff) diff.value = src.texture;
    if (texel) (texel.value as THREE.Vector2).set(1 / src.width, 1 / src.height);
    if (off) off.value = offset;

    this.renderer.setRenderTarget(dst);
    this.renderer.render(this.quadScene, this.quadCamera);
  }

  private setCompositeUniform(name: string, value: number): void {
    const uniform = this.compositeMat.uniforms[name];
    if (uniform) {
      uniform.value = value;
    }
  }
}
