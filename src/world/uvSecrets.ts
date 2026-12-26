import * as THREE from 'three';
import type { Vec3Like } from './collision';

export interface UvSecretDef {
  id: string;
  lines: readonly string[];
  motif?: 'tallies' | 'arrow_up' | 'scratch';
  x: number;
  y: number;
  z: number;
  rotY: number;
}

export const FACILITY_UV_SECRETS: readonly UvSecretDef[] = [
  {
    id: 'uv_corridor_run',
    lines: ['IT MOVES IN THE BLINK', 'DO NOT LET IT FLICKER'],
    motif: 'tallies',
    x: -4.2,
    y: 1.65,
    z: -7.82,
    rotY: 0,
  },
  {
    id: 'uv_sec_peek',
    lines: ['SHUT UP', 'IT HEARS YOU BREATHE'],
    motif: 'scratch',
    x: 3.82,
    y: 1.72,
    z: -1.8,
    rotY: -Math.PI / 2,
  },
  {
    id: 'uv_storage_up',
    lines: ['STOP WALKING', 'LOOK UP AT THE PIPES'],
    motif: 'arrow_up',
    x: -13.82,
    y: 1.85,
    z: -4.6,
    rotY: Math.PI / 2,
  },
  {
    id: 'uv_mimic_warn',
    lines: ['THERE WERE TWO CRATES', 'NOW THERE ARE THREE'],
    motif: 'tallies',
    x: -11.0,
    y: 1.68,
    z: -9.82,
    rotY: 0,
  },
  {
    id: 'uv_gen_flare',
    lines: ['FUEL AT ZERO', 'ONLY THE FLARES HELD IT'],
    motif: 'scratch',
    x: 14.82,
    y: 1.75,
    z: -4.2,
    rotY: -Math.PI / 2,
  },
];

/**
 * Pure deterministic UV revelation visibility in [0, 1] when swept by UV Inspect ([U])
 * or an Overclocked Strobe Burst beam.
 */
export function computeUvVisibility(
  secretPos: Vec3Like,
  beamOrigin: Vec3Like,
  beamDir: Vec3Like,
  uvActive: boolean,
  maxRange = 9.5,
): number {
  if (!uvActive) return 0;
  const dx = secretPos.x - beamOrigin.x;
  const dy = secretPos.y - beamOrigin.y;
  const dz = secretPos.z - beamOrigin.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist > maxRange || dist < 0.05) return 0;

  const dot = (dx * beamDir.x + dy * beamDir.y + dz * beamDir.z) / dist;
  if (dot < 0.82) return 0;

  const angleFactor = Math.min(1, (dot - 0.82) / 0.14);
  const distFactor = Math.max(0, 1 - dist / maxRange);
  return Math.max(0, Math.min(1, angleFactor * distFactor * 1.35));
}

// Hand-scrawled stroke definitions in [0..1] glyph box so wall writing never looks like a clean font
const GLYPH_STROKES: Record<string, readonly (readonly [number, number][])[]> = {
  A: [
    [
      [0.05, 1],
      [0.5, 0],
      [0.95, 1],
    ],
    [
      [0.2, 0.66],
      [0.82, 0.62],
    ],
  ],
  B: [
    [
      [0.12, 0],
      [0.12, 1],
    ],
    [
      [0.12, 0.04],
      [0.78, 0.12],
      [0.82, 0.44],
      [0.14, 0.5],
      [0.88, 0.58],
      [0.82, 0.94],
      [0.12, 0.98],
    ],
  ],
  C: [
    [
      [0.9, 0.18],
      [0.45, 0.02],
      [0.12, 0.25],
      [0.12, 0.78],
      [0.48, 0.98],
      [0.92, 0.82],
    ],
  ],
  D: [
    [
      [0.14, 0.02],
      [0.14, 0.98],
    ],
    [
      [0.14, 0.04],
      [0.72, 0.14],
      [0.9, 0.52],
      [0.7, 0.9],
      [0.14, 0.96],
    ],
  ],
  E: [
    [
      [0.86, 0.04],
      [0.14, 0.04],
      [0.14, 0.96],
      [0.88, 0.96],
    ],
    [
      [0.14, 0.5],
      [0.72, 0.48],
    ],
  ],
  F: [
    [
      [0.86, 0.04],
      [0.14, 0.04],
      [0.14, 0.98],
    ],
    [
      [0.14, 0.5],
      [0.7, 0.48],
    ],
  ],
  G: [
    [
      [0.88, 0.16],
      [0.48, 0.02],
      [0.12, 0.28],
      [0.14, 0.78],
      [0.54, 0.98],
      [0.9, 0.78],
      [0.9, 0.52],
      [0.52, 0.52],
    ],
  ],
  H: [
    [
      [0.14, 0.02],
      [0.14, 0.98],
    ],
    [
      [0.86, 0.02],
      [0.86, 0.98],
    ],
    [
      [0.14, 0.5],
      [0.86, 0.46],
    ],
  ],
  I: [
    [
      [0.24, 0.04],
      [0.78, 0.04],
    ],
    [
      [0.5, 0.04],
      [0.5, 0.96],
    ],
    [
      [0.22, 0.96],
      [0.78, 0.96],
    ],
  ],
  K: [
    [
      [0.16, 0.02],
      [0.16, 0.98],
    ],
    [
      [0.86, 0.04],
      [0.18, 0.54],
      [0.88, 0.98],
    ],
  ],
  L: [
    [
      [0.16, 0.02],
      [0.16, 0.96],
      [0.88, 0.94],
    ],
  ],
  M: [
    [
      [0.08, 0.98],
      [0.12, 0.04],
      [0.5, 0.62],
      [0.88, 0.04],
      [0.92, 0.98],
    ],
  ],
  N: [
    [
      [0.14, 0.98],
      [0.14, 0.04],
      [0.86, 0.96],
      [0.86, 0.02],
    ],
  ],
  O: [
    [
      [0.5, 0.02],
      [0.14, 0.24],
      [0.12, 0.76],
      [0.5, 0.98],
      [0.88, 0.74],
      [0.86, 0.24],
      [0.5, 0.02],
    ],
  ],
  P: [
    [
      [0.16, 0.98],
      [0.16, 0.04],
      [0.78, 0.08],
      [0.86, 0.34],
      [0.7, 0.54],
      [0.16, 0.54],
    ],
  ],
  R: [
    [
      [0.16, 0.98],
      [0.16, 0.04],
      [0.78, 0.08],
      [0.84, 0.36],
      [0.18, 0.52],
      [0.88, 0.98],
    ],
  ],
  S: [
    [
      [0.86, 0.16],
      [0.5, 0.02],
      [0.16, 0.18],
      [0.2, 0.44],
      [0.82, 0.58],
      [0.84, 0.84],
      [0.46, 0.98],
      [0.12, 0.84],
    ],
  ],
  T: [
    [
      [0.08, 0.06],
      [0.92, 0.04],
    ],
    [
      [0.5, 0.06],
      [0.48, 0.98],
    ],
  ],
  U: [
    [
      [0.14, 0.04],
      [0.16, 0.78],
      [0.48, 0.98],
      [0.84, 0.78],
      [0.86, 0.04],
    ],
  ],
  V: [
    [
      [0.1, 0.04],
      [0.5, 0.98],
      [0.9, 0.04],
    ],
  ],
  W: [
    [
      [0.06, 0.04],
      [0.26, 0.98],
      [0.5, 0.44],
      [0.74, 0.98],
      [0.94, 0.04],
    ],
  ],
  Y: [
    [
      [0.12, 0.04],
      [0.5, 0.48],
      [0.88, 0.04],
    ],
    [
      [0.5, 0.48],
      [0.48, 0.98],
    ],
  ],
  Z: [
    [
      [0.12, 0.06],
      [0.88, 0.06],
      [0.14, 0.94],
      [0.9, 0.94],
    ],
  ],
};

function hashJitter(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

function drawScrawledLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  topY: number,
  glyphW: number,
  glyphH: number,
  seedOffset: number,
): void {
  const stepX = glyphW * 1.18;
  const totalW = text.length * stepX;
  const startX = centerX - totalW / 2;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]?.toUpperCase() ?? ' ';
    const strokes = GLYPH_STROKES[ch];
    if (!strokes) continue;

    const gx = startX + i * stepX + hashJitter(seedOffset + i * 7) * 2.5;
    const gy = topY + hashJitter(seedOffset + i * 13) * 4.5;
    const tilt = hashJitter(seedOffset + i * 19) * 0.1;

    // Double-pass dry-brush chalk stroke for frantic hand-scrawled texture
    for (let pass = 0; pass < 2; pass++) {
      ctx.lineWidth = pass === 0 ? 4.2 : 2.1;
      ctx.strokeStyle = pass === 0 ? 'rgba(216, 180, 254, 0.72)' : 'rgba(245, 240, 255, 0.94)';
      for (let sIdx = 0; sIdx < strokes.length; sIdx++) {
        const pts = strokes[sIdx];
        if (!pts || pts.length < 2) continue;
        ctx.beginPath();
        pts.forEach(([px, py], pIdx) => {
          const jx = hashJitter(seedOffset + i * 31 + sIdx * 11 + pIdx * 5 + pass * 41) * 2.4;
          const jy = hashJitter(seedOffset + i * 37 + sIdx * 17 + pIdx * 7 + pass * 53) * 2.4;
          const x = gx + px * glyphW + (py - 0.5) * glyphW * tilt + jx;
          const y = gy + py * glyphH + jy;
          if (pIdx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
      }
    }
  }
}

function buildUvGraffitiTexture(def: UvSecretDef): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create 2D canvas for UV secret');
  }

  ctx.clearRect(0, 0, 512, 256);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.translate(256, 128);
  ctx.rotate(-0.055);
  ctx.translate(-256, -128);

  ctx.shadowColor = '#a855f7';
  ctx.shadowBlur = 10;

  let seed = 17;
  for (let i = 0; i < def.id.length; i++) seed += def.id.charCodeAt(i) * (i + 3);

  const line0 = def.lines[0] ?? '';
  const line1 = def.lines[1] ?? '';
  drawScrawledLine(ctx, line0, 256, 54, Math.min(18, 390 / Math.max(8, line0.length)), 42, seed);
  if (line1) {
    drawScrawledLine(
      ctx,
      line1,
      256,
      118,
      Math.min(15, 410 / Math.max(10, line1.length)),
      34,
      seed + 113,
    );
  }

  // Raw survivor wall motifs: frantic tally marks, ceiling arrows, or double slash underline
  ctx.strokeStyle = 'rgba(233, 213, 255, 0.85)';
  ctx.lineWidth = 3.2;
  if (def.motif === 'tallies') {
    for (let g = 0; g < 3; g++) {
      const base = 158 + g * 76;
      for (let t = 0; t < 4; t++) {
        ctx.beginPath();
        ctx.moveTo(base + t * 11, 178 + hashJitter(seed + g * 9 + t) * 3);
        ctx.lineTo(base + t * 11 - 3, 212 + hashJitter(seed + g * 11 + t) * 4);
        ctx.stroke();
      }
      // Diagonal slash across 4 marks
      ctx.beginPath();
      ctx.moveTo(base - 6, 206);
      ctx.lineTo(base + 42, 182);
      ctx.stroke();
    }
  } else if (def.motif === 'arrow_up') {
    ctx.beginPath();
    ctx.moveTo(256, 224);
    ctx.lineTo(259, 172);
    ctx.moveTo(240, 188);
    ctx.lineTo(259, 170);
    ctx.lineTo(276, 189);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(96, 174);
    ctx.lineTo(418, 166);
    ctx.moveTo(120, 184);
    ctx.lineTo(396, 179);
    ctx.stroke();
  }

  // Subtle dried-chalk spatter dots
  ctx.fillStyle = 'rgba(233, 213, 255, 0.55)';
  for (let d = 0; d < 28; d++) {
    const dx = 70 + (hashJitter(seed + d * 17) * 0.5 + 0.5) * 372;
    const dy = 38 + (hashJitter(seed + d * 23) * 0.5 + 0.5) * 184;
    const dr = 1 + Math.abs(hashJitter(seed + d * 29)) * 2.1;
    ctx.beginPath();
    ctx.arc(dx, dy, dr, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Renders 5 hidden hand-scrawled fluorescent UV wall warnings invisible in normal light
 * and revealed smoothly when illuminated by UV Inspect ([U]) or an Overclocked Strobe Burst.
 */
export class UvSecretsLayer {
  readonly group = new THREE.Group();
  private readonly items: {
    def: UvSecretDef;
    mat: THREE.MeshBasicMaterial;
    alpha: number;
  }[] = [];
  private readonly textures: THREE.CanvasTexture[] = [];
  private readonly planeGeo: THREE.PlaneGeometry;

  constructor(defs: readonly UvSecretDef[] = FACILITY_UV_SECRETS) {
    this.group.name = 'UvSecretsLayer';
    this.planeGeo = new THREE.PlaneGeometry(1.75, 0.88);

    for (const def of defs) {
      const tex = buildUvGraffitiTexture(def);
      this.textures.push(tex);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        color: new THREE.Color(2.0, 1.45, 2.9),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });

      const mesh = new THREE.Mesh(this.planeGeo, mat);
      mesh.position.set(def.x, def.y, def.z);
      mesh.rotation.y = def.rotY;
      this.group.add(mesh);
      this.items.push({ def, mat, alpha: 0 });
    }
  }

  update(dt: number, beamOrigin: Vec3Like, beamDir: Vec3Like, uvBeamActive: boolean): void {
    const rate = Math.min(1, dt * 8);
    for (const item of this.items) {
      const target = computeUvVisibility(item.def, beamOrigin, beamDir, uvBeamActive);
      item.alpha += (target - item.alpha) * rate;
      item.mat.opacity = item.alpha;
    }
  }

  dispose(): void {
    this.planeGeo.dispose();
    for (const tex of this.textures) tex.dispose();
    for (const item of this.items) item.mat.dispose();
  }
}
