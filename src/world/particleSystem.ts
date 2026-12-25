import * as THREE from 'three';
import { REFLECTION_SKIP_LAYER } from '../lighting/wetFloorReflector';
import type { Vec3Like } from './collision';

interface BurstParticle {
  alive: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  gravity: number;
  r: number;
  g: number;
  b: number;
}

const DUST_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform vec3 uBeamOrigin;
  uniform vec3 uBeamDir;
  uniform float uBeamActive;
  uniform float uAmbientBoost;
  attribute float aPhase;
  attribute float aSize;
  varying float vAlpha;

  void main() {
    vec3 pos = position;
    pos.x += sin(uTime * 0.35 + aPhase) * 0.22;
    pos.y += mod(uTime * 0.045 + aPhase * 0.25, 2.8) - 1.4;
    pos.z += cos(uTime * 0.29 + aPhase * 1.3) * 0.22;

    // Brighten motes passing directly through the player's flashlight cone!
    float coneGlow = 0.0;
    if (uBeamActive > 0.1) {
      vec3 toP = pos - uBeamOrigin;
      float dist = length(toP);
      if (dist > 0.25 && dist < 11.0) {
        float alignment = dot(toP / dist, uBeamDir);
        float cone = smoothstep(0.86, 0.985, alignment);
        float falloff = 1.0 - smoothstep(0.6, 11.0, dist);
        coneGlow = cone * falloff * uBeamActive * 0.95;
      }
    }

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float nearFade = smoothstep(0.65, 2.2, -mvPos.z);
    float distFade = 1.0 - smoothstep(5.0, 16.0, -mvPos.z);
    vAlpha = clamp((0.16 * uAmbientBoost + coneGlow) * nearFade * distFade, 0.0, 0.72);
    gl_PointSize = clamp(aSize * (16.0 / max(0.85, -mvPos.z)), 1.5, 6.2);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const DUST_FRAGMENT = /* glsl */ `
  varying float vAlpha;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = dot(c, c);
    if (d > 0.25) discard;
    float soft = smoothstep(0.25, 0.02, d);
    gl_FragColor = vec4(0.92, 0.96, 1.0, soft * vAlpha);
  }
`;

const BURST_VERTEX = /* glsl */ `
  attribute vec3 aColor;
  attribute float aAlpha;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aAlpha > 0.01 ? clamp(22.0 / max(0.9, -mvPos.z), 2.5, 13.0) : 0.0;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const BURST_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    if (vAlpha <= 0.01) discard;
    vec2 c = gl_PointCoord - 0.5;
    float d = dot(c, c);
    if (d > 0.25) discard;
    float soft = smoothstep(0.25, 0.0, d);
    gl_FragColor = vec4(vColor, soft * vAlpha);
  }
`;

/**
 * Lightweight 2-draw-call atmospheric particle engine:
 * 1. Light-reactive floating facility dust motes (catch the flashlight beam!)
 * 2. Pooled burst emitter for electrical sparks, Generator Bay steam plumes, flare embers, and freeze frost mist.
 */
export class FacilityParticleSystem {
  readonly group = new THREE.Group();
  private readonly dustGeo: THREE.BufferGeometry;
  private readonly dustMat: THREE.ShaderMaterial;
  private readonly burstGeo: THREE.BufferGeometry;
  private readonly burstMat: THREE.ShaderMaterial;

  private readonly burstPool: BurstParticle[];
  private readonly burstPos: Float32Array;
  private readonly burstCol: Float32Array;
  private readonly burstAlpha: Float32Array;
  private nextPoolIndex = 0;
  private steamTimer = 0;

  constructor(dustCount = 340, burstCapacity = 220) {
    this.group.name = 'FacilityParticles';

    // 1. Dust Motes distributed across facility bounds (-14..15, 0.3..3.1, -16..4)
    const dustPositions = new Float32Array(dustCount * 3);
    const dustPhases = new Float32Array(dustCount);
    const dustSizes = new Float32Array(dustCount);

    for (let i = 0; i < dustCount; i++) {
      // Deterministic Halton-like spread
      const fx = ((i * 73.17) % 100) / 100;
      const fy = ((i * 37.91) % 100) / 100;
      const fz = ((i * 59.43) % 100) / 100;
      dustPositions[i * 3] = -13.5 + fx * 28.0;
      dustPositions[i * 3 + 1] = 0.5 + fy * 2.5;
      dustPositions[i * 3 + 2] = -15.5 + fz * 19.0;
      dustPhases[i] = i * 1.37;
      dustSizes[i] = 0.32 + (i % 5) * 0.11;
    }

    this.dustGeo = new THREE.BufferGeometry();
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    this.dustGeo.setAttribute('aPhase', new THREE.BufferAttribute(dustPhases, 1));
    this.dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dustSizes, 1));

    this.dustMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uBeamOrigin: { value: new THREE.Vector3() },
        uBeamDir: { value: new THREE.Vector3(0, 0, -1) },
        uBeamActive: { value: 0 },
        uAmbientBoost: { value: 1 },
      },
      vertexShader: DUST_VERTEX,
      fragmentShader: DUST_FRAGMENT,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const dustPoints = new THREE.Points(this.dustGeo, this.dustMat);
    dustPoints.frustumCulled = false;

    // 2. Pooled Sparks / Steam / Frost / Flare Embers
    this.burstPool = Array.from({ length: burstCapacity }, () => ({
      alive: false,
      x: 0,
      y: -50,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 0,
      life: 1,
      gravity: 0,
      r: 1,
      g: 1,
      b: 1,
    }));
    this.burstPos = new Float32Array(burstCapacity * 3);
    this.burstCol = new Float32Array(burstCapacity * 3);
    this.burstAlpha = new Float32Array(burstCapacity);

    this.burstGeo = new THREE.BufferGeometry();
    this.burstGeo.setAttribute('position', new THREE.BufferAttribute(this.burstPos, 3));
    this.burstGeo.setAttribute('aColor', new THREE.BufferAttribute(this.burstCol, 3));
    this.burstGeo.setAttribute('aAlpha', new THREE.BufferAttribute(this.burstAlpha, 1));

    this.burstMat = new THREE.ShaderMaterial({
      vertexShader: BURST_VERTEX,
      fragmentShader: BURST_FRAGMENT,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const burstPoints = new THREE.Points(this.burstGeo, this.burstMat);
    burstPoints.frustumCulled = false;

    this.group.add(dustPoints, burstPoints);
    dustPoints.layers.set(REFLECTION_SKIP_LAYER);
  }

  emitSparks(pos: Vec3Like, count = 18): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 1.2 + Math.random() * 2.8;
      this.spawn({
        x: pos.x,
        y: pos.y,
        z: pos.z,
        vx: Math.cos(a) * spd,
        vy: 0.5 + Math.random() * 2.4,
        vz: Math.sin(a) * spd,
        life: 0.45 + Math.random() * 0.45,
        gravity: -7.5,
        r: 2.6,
        g: 1.7 + Math.random() * 0.6,
        b: 0.45,
      });
    }
  }

  emitFrostBurst(pos: Vec3Like, count = 14): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 0.4 + Math.random() * 1.1;
      this.spawn({
        x: pos.x + (Math.random() - 0.5) * 0.35,
        y: pos.y + 0.6 + Math.random() * 1.1,
        z: pos.z + (Math.random() - 0.5) * 0.35,
        vx: Math.cos(a) * spd,
        vy: 0.35 + Math.random() * 0.7,
        vz: Math.sin(a) * spd,
        life: 0.65 + Math.random() * 0.45,
        gravity: -0.4,
        r: 0.65,
        g: 1.65,
        b: 2.6,
      });
    }
  }

  emitFlareSmoke(pos: Vec3Like): void {
    this.spawn({
      x: pos.x + (Math.random() - 0.5) * 0.08,
      y: pos.y + 0.08,
      z: pos.z + (Math.random() - 0.5) * 0.08,
      vx: (Math.random() - 0.5) * 0.35,
      vy: 0.6 + Math.random() * 0.55,
      vz: (Math.random() - 0.5) * 0.35,
      life: 0.5 + Math.random() * 0.35,
      gravity: 0.15,
      r: 2.5,
      g: 0.32,
      b: 0.25,
    });
  }

  update(
    dt: number,
    elapsedTime: number,
    beamOrigin: Vec3Like,
    beamDir: Vec3Like,
    beamStrength: number,
    generatorRunning: boolean,
    ambientPowerFactor: number,
  ): void {
    const uTime = this.dustMat.uniforms['uTime'];
    const uOrigin = this.dustMat.uniforms['uBeamOrigin'];
    const uDir = this.dustMat.uniforms['uBeamDir'];
    const uActive = this.dustMat.uniforms['uBeamActive'];
    const uAmbient = this.dustMat.uniforms['uAmbientBoost'];

    if (uTime) uTime.value = elapsedTime;
    if (uOrigin) (uOrigin.value as THREE.Vector3).set(beamOrigin.x, beamOrigin.y, beamOrigin.z);
    if (uDir) (uDir.value as THREE.Vector3).set(beamDir.x, beamDir.y, beamDir.z).normalize();
    if (uActive) uActive.value = beamStrength;
    if (uAmbient) uAmbient.value = 0.4 + ambientPowerFactor * 0.85;

    // Continuous subtle Generator Bay exhaust steam plumes when generator runs
    if (generatorRunning) {
      this.steamTimer -= dt;
      if (this.steamTimer <= 0) {
        this.steamTimer = 0.16;
        this.spawn({
          x: 12.75 + (Math.random() - 0.5) * 0.12,
          y: 2.85,
          z: -6.72 + (Math.random() - 0.5) * 0.12,
          vx: (Math.random() - 0.5) * 0.22,
          vy: 0.45 + Math.random() * 0.25,
          vz: (Math.random() - 0.5) * 0.22,
          life: 1.35,
          gravity: 0.1,
          r: 0.55,
          g: 0.62,
          b: 0.72,
        });
      }
    }

    let dirty = false;
    for (let i = 0; i < this.burstPool.length; i++) {
      const p = this.burstPool[i];
      if (!p) continue;
      if (!p.alive) {
        if (this.burstAlpha[i] !== 0) {
          this.burstAlpha[i] = 0;
          dirty = true;
        }
        continue;
      }

      p.age += dt;
      if (p.age >= p.life) {
        p.alive = false;
        this.burstAlpha[i] = 0;
        dirty = true;
        continue;
      }

      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.03, p.y + p.vy * dt);
      p.z += p.vz * dt;
      if (p.y <= 0.035 && p.vy < 0) {
        p.vy = -p.vy * 0.35;
        p.vx *= 0.72;
        p.vz *= 0.72;
      }

      const lifeFrac = 1 - p.age / p.life;
      this.burstPos[i * 3] = p.x;
      this.burstPos[i * 3 + 1] = p.y;
      this.burstPos[i * 3 + 2] = p.z;
      this.burstCol[i * 3] = p.r;
      this.burstCol[i * 3 + 1] = p.g;
      this.burstCol[i * 3 + 2] = p.b;
      this.burstAlpha[i] = lifeFrac * lifeFrac * 0.95;
      dirty = true;
    }

    if (dirty) {
      (this.burstGeo.attributes['position'] as THREE.BufferAttribute).needsUpdate = true;
      (this.burstGeo.attributes['aColor'] as THREE.BufferAttribute).needsUpdate = true;
      (this.burstGeo.attributes['aAlpha'] as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  private spawn(cfg: Omit<BurstParticle, 'alive' | 'age'>): void {
    const p = this.burstPool[this.nextPoolIndex];
    this.nextPoolIndex = (this.nextPoolIndex + 1) % this.burstPool.length;
    if (!p) return;
    p.alive = true;
    p.age = 0;
    p.x = cfg.x;
    p.y = cfg.y;
    p.z = cfg.z;
    p.vx = cfg.vx;
    p.vy = cfg.vy;
    p.vz = cfg.vz;
    p.life = cfg.life;
    p.gravity = cfg.gravity;
    p.r = cfg.r;
    p.g = cfg.g;
    p.b = cfg.b;
  }

  dispose(): void {
    this.dustGeo.dispose();
    this.dustMat.dispose();
    this.burstGeo.dispose();
    this.burstMat.dispose();
  }
}
