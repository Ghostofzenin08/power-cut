import * as THREE from 'three';
import type { Vec3Like } from './collision';

export interface UvSecretDef {
  id: string;
  lines: readonly string[];
  x: number;
  y: number;
  z: number;
  rotY: number;
}

export const FACILITY_UV_SECRETS: readonly UvSecretDef[] = [
  {
    id: 'uv_corridor_run',
    lines: ['IT HEARS YOU RUN', 'CROUCH [C] IN THE DARK'],
    x: -4.2,
    y: 1.65,
    z: -7.82,
    rotY: 0,
  },
  {
    id: 'uv_sec_peek',
    lines: ['HOLD [E] TO PEEK SLOWLY', 'DO NOT SLAM BULKHEADS'],
    x: 3.82,
    y: 1.72,
    z: -1.8,
    rotY: -Math.PI / 2,
  },
  {
    id: 'uv_storage_up',
    lines: ['LOOK UP ABOVE PIPES', 'LURKERS DROP FROM CEILING'],
    x: -13.82,
    y: 1.85,
    z: -4.6,
    rotY: Math.PI / 2,
  },
  {
    id: 'uv_mimic_warn',
    lines: ['COUNT THE CRATES TWICE', 'DO NOT TURN YOUR BACK'],
    x: -11.0,
    y: 1.68,
    z: -9.82,
    rotY: 0,
  },
  {
    id: 'uv_gen_flare',
    lines: ['BLACKOUT PROTOCOL:', '[G] FLARES FREEZE THEM'],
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

function buildUvGraffitiTexture(lines: readonly string[]): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create 2D canvas for UV secret');
  }

  ctx.clearRect(0, 0, 512, 256);
  ctx.save();
  ctx.translate(256, 128);
  ctx.rotate(-0.045);

  ctx.shadowColor = '#c084fc';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#e9d5ff';
  ctx.textAlign = 'center';

  lines.forEach((line, idx) => {
    ctx.font = idx === 0 ? 'bold 38px ui-monospace, Consolas, monospace' : 'bold 26px ui-monospace, Consolas, monospace';
    ctx.fillText(line, 0, idx === 0 ? -18 : 34);
  });

  // Scratched underline for hand-scrawled survivor urgency
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-195, 58);
  ctx.lineTo(195, 52);
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Renders 5 hidden fluorescent UV wall warnings invisible in normal light and revealed
 * smoothly when illuminated by UV Inspect ([U]) or an Overclocked Strobe Burst.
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
      const tex = buildUvGraffitiTexture(def.lines);
      this.textures.push(tex);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        color: new THREE.Color(2.2, 1.5, 3.2), // HDR emissive tint so UV glow blooms softly!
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
