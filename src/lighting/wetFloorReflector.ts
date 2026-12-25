import * as THREE from 'three';
import { computeWorldUvRepeat } from '../world/proceduralTextures';

export interface WetFloorZoneDef {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  roughnessMap: THREE.Texture;
  normalMap: THREE.Texture;
  tint: number;
  maxOpacity: number;
}

const PUDDLE_VERTEX = /* glsl */ `
  uniform mat4 uTextureMatrix;
  varying vec4 vReflectUv;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vReflectUv = uTextureMatrix * worldPos;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const PUDDLE_FRAGMENT = /* glsl */ `
  uniform sampler2D tReflection;
  uniform sampler2D tRoughness;
  uniform sampler2D tNormal;
  uniform float uTime;
  uniform vec3 uTint;
  uniform float uMaxOpacity;
  uniform float uPowerFactor;
  varying vec4 vReflectUv;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    float rough = texture2D(tRoughness, vUv).r;
    // Wet puddles & oil patches have low roughness (< 0.36); dry concrete stays transparent
    float wetness = 1.0 - smoothstep(0.14, 0.44, rough);
    if (wetness <= 0.02) discard;

    vec2 proj = vReflectUv.xy / max(0.0001, vReflectUv.w);

    // Subtle animated surface ripple distortion inside wet pools
    vec3 n1 = texture2D(tNormal, vUv * 1.4 + vec2(uTime * 0.015, uTime * 0.011)).rgb * 2.0 - 1.0;
    float ripple = sin(vWorldPos.x * 7.0 + uTime * 2.1) * cos(vWorldPos.z * 7.0 - uTime * 1.8) * 0.0022;
    vec2 distUv = clamp(proj + (n1.xy * 0.012 + vec2(ripple)) * wetness, 0.002, 0.998);

    vec3 refl = texture2D(tReflection, distUv).rgb * uTint;

    // Schlick Fresnel grazing-angle boost so puddles shine dramatically down long hallways
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float ndotv = clamp(viewDir.y, 0.0, 1.0);
    float fresnel = 0.24 + 0.76 * pow(1.0 - ndotv, 3.2);

    // Distance fog blend matching scene dark atmosphere
    float dist = length(cameraPosition - vWorldPos);
    float fogFade = exp(-dist * dist * 0.0022);

    float alpha = clamp(wetness * fresnel * uMaxOpacity * fogFade * (0.45 + 0.55 * uPowerFactor), 0.0, 0.92);
    gl_FragColor = vec4(refl, alpha);
  }
`;

/** Layer index reserved for foreground viewmodel/particles skipped during floor reflection renders. */
export const REFLECTION_SKIP_LAYER = 1;

/**
 * Half-resolution planar floor reflection pass masked by procedural wet-puddle roughness maps.
 * Mirrors live crimson flares, glowing Stalker eyes, bulkhead emergency strips, and overhead
 * fixtures upside-down inside wet corridor concrete & oiled generator steel puddles.
 */
export class WetFloorReflector {
  readonly group = new THREE.Group();
  private readonly renderTarget: THREE.WebGLRenderTarget;
  private readonly virtualCamera = new THREE.PerspectiveCamera();
  private readonly textureMatrix = new THREE.Matrix4();
  private readonly materials: THREE.ShaderMaterial[] = [];
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly planeY = 0.004;

  // Scratch vectors to avoid per-frame GC
  private readonly normal = new THREE.Vector3(0, 1, 0);
  private readonly planePos = new THREE.Vector3(0, 0.004, 0);
  private readonly camPos = new THREE.Vector3();
  private readonly viewVec = new THREE.Vector3();
  private readonly targetVec = new THREE.Vector3();
  private readonly lookAtPos = new THREE.Vector3();
  private readonly rotMat = new THREE.Matrix4();
  private readonly reflPlane = new THREE.Plane();
  private readonly clipPlane = new THREE.Vector4();
  private readonly qVec = new THREE.Vector4();

  private enabled = true;
  private frameThrottle = 1;
  private frameCounter = 0;

  constructor(zones: readonly WetFloorZoneDef[], width: number, height: number) {
    this.group.name = 'WetFloorReflector';

    const rw = Math.max(64, Math.floor(width * 0.4));
    const rh = Math.max(64, Math.floor(height * 0.4));
    this.renderTarget = new THREE.WebGLRenderTarget(rw, rh, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
    });

    // Only render layer 0 (world & entities), skipping layer 1 (first-person rig, dust)
    this.virtualCamera.layers.set(0);

    for (const zone of zones) {
      const w = zone.maxX - zone.minX;
      const d = zone.maxZ - zone.minZ;
      const cx = (zone.minX + zone.maxX) / 2;
      const cz = (zone.minZ + zone.maxZ) / 2;

      const geo = new THREE.PlaneGeometry(w, d);
      const repX = computeWorldUvRepeat(w, 2.5);
      const repZ = computeWorldUvRepeat(d, 2.5);
      const uvAttr = geo.attributes['uv'];
      if (uvAttr) {
        for (let i = 0; i < uvAttr.count; i++) {
          uvAttr.setXY(i, uvAttr.getX(i) * repX, uvAttr.getY(i) * repZ);
        }
        uvAttr.needsUpdate = true;
      }

      const mat = new THREE.ShaderMaterial({
        uniforms: {
          tReflection: { value: this.renderTarget.texture },
          tRoughness: { value: zone.roughnessMap },
          tNormal: { value: zone.normalMap },
          uTextureMatrix: { value: this.textureMatrix },
          uTime: { value: 0 },
          uTint: { value: new THREE.Color(zone.tint) },
          uMaxOpacity: { value: zone.maxOpacity },
          uPowerFactor: { value: 1.0 },
        },
        vertexShader: PUDDLE_VERTEX,
        fragmentShader: PUDDLE_FRAGMENT,
        transparent: true,
        depthWrite: false,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(cx, this.planeY, cz);
      mesh.renderOrder = 2;

      this.geometries.push(geo);
      this.materials.push(mat);
      this.group.add(mesh);
    }
  }

  setQuality(quality: 'low' | 'medium' | 'high'): void {
    this.enabled = quality !== 'low';
    this.frameThrottle = quality === 'high' ? 1 : 2;
    this.group.visible = this.enabled;
  }

  setSize(width: number, height: number): void {
    const scale = this.frameThrottle === 1 ? 0.42 : 0.32;
    this.renderTarget.setSize(
      Math.max(64, Math.floor(width * scale)),
      Math.max(64, Math.floor(height * scale)),
    );
  }

  /**
   * Renders the mirrored virtual camera into the half-res reflection buffer once per frame
   * (skipping shadow map regeneration and layer-1 foreground elements).
   */
  updateReflection(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    elapsedTime: number,
    powerFactor: number,
  ): void {
    if (!this.enabled) return;

    for (const mat of this.materials) {
      const uTime = mat.uniforms['uTime'];
      const uPow = mat.uniforms['uPowerFactor'];
      if (uTime) uTime.value = elapsedTime;
      if (uPow) uPow.value = powerFactor;
    }

    this.frameCounter += 1;
    if (this.frameThrottle > 1 && this.frameCounter % this.frameThrottle !== 0) {
      return;
    }

    camera.updateMatrixWorld();
    this.camPos.setFromMatrixPosition(camera.matrixWorld);
    if (this.camPos.y <= this.planeY + 0.02) return;

    // Reflect camera position & look vector across horizontal floor plane y = planeY
    this.viewVec.subVectors(this.planePos, this.camPos);
    this.viewVec.reflect(this.normal).negate().add(this.planePos);

    this.rotMat.extractRotation(camera.matrixWorld);
    this.lookAtPos.set(0, 0, -1).applyMatrix4(this.rotMat).add(this.camPos);
    this.targetVec.subVectors(this.planePos, this.lookAtPos);
    this.targetVec.reflect(this.normal).negate().add(this.planePos);

    this.virtualCamera.position.copy(this.viewVec);
    this.virtualCamera.up.set(0, 1, 0).applyMatrix4(this.rotMat).reflect(this.normal);
    this.virtualCamera.lookAt(this.targetVec);
    this.virtualCamera.far = camera.far;
    this.virtualCamera.near = camera.near;
    this.virtualCamera.updateMatrixWorld();
    this.virtualCamera.projectionMatrix.copy(camera.projectionMatrix);

    // Texture projection matrix mapping world coords -> reflection UV
    this.textureMatrix.set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0,
    );
    this.textureMatrix.multiply(this.virtualCamera.projectionMatrix);
    this.textureMatrix.multiply(this.virtualCamera.matrixWorldInverse);

    // Oblique near-plane clipping at y = planeY so geometry beneath floor is culled cleanly
    this.reflPlane.setFromNormalAndCoplanarPoint(this.normal, this.planePos);
    this.reflPlane.applyMatrix4(this.virtualCamera.matrixWorldInverse);
    this.clipPlane.set(
      this.reflPlane.normal.x,
      this.reflPlane.normal.y,
      this.reflPlane.normal.z,
      this.reflPlane.constant,
    );

    const pm = this.virtualCamera.projectionMatrix;
    this.qVec.x = (Math.sign(this.clipPlane.x) + pm.elements[8]) / pm.elements[0];
    this.qVec.y = (Math.sign(this.clipPlane.y) + pm.elements[9]) / pm.elements[5];
    this.qVec.z = -1.0;
    this.qVec.w = (1.0 + pm.elements[10]) / pm.elements[14];
    this.clipPlane.multiplyScalar(2.0 / Math.max(0.0001, this.clipPlane.dot(this.qVec)));

    pm.elements[2] = this.clipPlane.x;
    pm.elements[6] = this.clipPlane.y;
    pm.elements[10] = this.clipPlane.z + 1.0 - 0.003;
    pm.elements[14] = this.clipPlane.w;

    // Render scene into half-res target without re-rendering shadows or reflector itself
    this.group.visible = false;
    const prevTarget = renderer.getRenderTarget();
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;

    renderer.setRenderTarget(this.renderTarget);
    renderer.clear();
    renderer.render(scene, this.virtualCamera);

    renderer.shadowMap.autoUpdate = prevShadowAuto;
    renderer.setRenderTarget(prevTarget);
    this.group.visible = true;
  }

  dispose(): void {
    this.renderTarget.dispose();
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
