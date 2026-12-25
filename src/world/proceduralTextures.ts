import * as THREE from 'three';
import { tileableFbm2D } from './noise2d';
import { heightBufferToNormalRGBA } from './normalMapMath';

export type RoomBiomeId =
  | 'security_office'
  | 'main_corridor'
  | 'storage_room'
  | 'generator_bay'
  | 'research_lab';

export interface BiomePbrSet {
  floorMap: THREE.CanvasTexture;
  floorNormal: THREE.DataTexture;
  floorRoughness: THREE.CanvasTexture;
  wallMap: THREE.CanvasTexture;
  wallNormal: THREE.DataTexture;
  wallRoughness: THREE.CanvasTexture;
}

export interface FacilityDecalTextures {
  sectorSecurity: THREE.CanvasTexture;
  sectorCorridor: THREE.CanvasTexture;
  highVoltage: THREE.CanvasTexture;
  bioLab: THREE.CanvasTexture;
  storageBay: THREE.CanvasTexture;
}

export interface ProceduralTextureSet {
  floor: THREE.CanvasTexture;
  floorNormal: THREE.DataTexture;
  floorRoughness: THREE.CanvasTexture;
  wall: THREE.CanvasTexture;
  wallNormal: THREE.DataTexture;
  wallRoughness: THREE.CanvasTexture;
  ceiling: THREE.CanvasTexture;
  ceilingNormal: THREE.DataTexture;
  crate: THREE.CanvasTexture;
  crateNormal: THREE.DataTexture;
  crateRoughness: THREE.CanvasTexture;
  door: THREE.CanvasTexture;
  doorNormal: THREE.DataTexture;
  doorRoughness: THREE.CanvasTexture;
  crtScreen: THREE.CanvasTexture;
  beamGradient: THREE.CanvasTexture;
  biomes: Record<RoomBiomeId, BiomePbrSet>;
  decals: FacilityDecalTextures;
  dispose: () => void;
}

/**
 * Pure helper computing world-space UV repeat counts for rectangular geometry
 * so wall/floor textures never stretch awkwardly across long corridors.
 */
export function computeWorldUvRepeat(spanMeters: number, tileMeters = 2.6): number {
  return Math.max(1, Math.round((spanMeters / Math.max(0.25, tileMeters)) * 2) / 2);
}

/**
 * Scales box UVs in-place proportional to real-world dimensions so tiled wall textures stay crisp.
 */
export function applyBoxWorldUvs(
  geo: THREE.BoxGeometry,
  width: number,
  height: number,
  depth: number,
  tileU = 2.6,
  tileV = 3.4,
): void {
  const uvAttr = geo.attributes['uv'];
  const normAttr = geo.attributes['normal'];
  if (!uvAttr || !normAttr) return;

  for (let i = 0; i < uvAttr.count; i++) {
    const nx = Math.abs(normAttr.getX(i));
    const ny = Math.abs(normAttr.getY(i));
    const u = uvAttr.getX(i);
    const v = uvAttr.getY(i);

    if (nx > 0.5) {
      uvAttr.setXY(i, u * (depth / tileU), v * (height / tileV));
    } else if (ny > 0.5) {
      uvAttr.setXY(i, u * (width / tileU), v * (depth / tileU));
    } else {
      uvAttr.setXY(i, u * (width / tileU), v * (height / tileV));
    }
  }
  uvAttr.needsUpdate = true;
}

function makeCanvas(size: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create 2D canvas context for procedural texture');
  }
  return { canvas, ctx };
}

function finalizeTexture(
  tex: THREE.CanvasTexture,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
  anisotropy: number,
  clampV = false,
): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = clampV ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function heightCanvasToNormal(
  ctx: CanvasRenderingContext2D,
  size: number,
  strength: number,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
  clampV = false,
): THREE.DataTexture {
  const img = ctx.getImageData(0, 0, size, size).data;
  const heights = new Uint8ClampedArray(size * size);
  for (let i = 0; i < size * size; i++) {
    const r = img[i * 4] ?? 0;
    const g = img[i * 4 + 1] ?? 0;
    const b = img[i * 4 + 2] ?? 0;
    heights[i] = Math.round(r * 0.299 + g * 0.587 + b * 0.114);
  }
  const rgba = heightBufferToNormalRGBA(heights, size, strength);
  const tex = new THREE.DataTexture(rgba, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = clampV ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function buildBiomeFloor(
  biome: RoomBiomeId,
  size: number,
  anisotropy: number,
  seed: number,
): {
  map: THREE.CanvasTexture;
  normal: THREE.DataTexture;
  roughness: THREE.CanvasTexture;
} {
  const diff = makeCanvas(size);
  const height = makeCanvas(size);
  const rough = makeCanvas(size);

  const dImg = diff.ctx.createImageData(size, size);
  const hImg = height.ctx.createImageData(size, size);
  const rImg = rough.ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n1 = tileableFbm2D(u, v, 6, 4, seed);
      const n2 = tileableFbm2D(u, v, 18, 3, seed + 41);
      const puddleNoise = tileableFbm2D(u, v, 3, 4, seed + 109);

      let r = 34;
      let g = 40;
      let b = 48;
      let h = 140 + (n2 - 0.5) * 35;
      let rg = 205;

      if (biome === 'security_office') {
        // Anti-static dark architectural slate rubber tiles with subtle raised studs
        const tileEdge = x % 128 < 4 || y % 128 < 4;
        const studDx = ((x % 32) - 16) / 16;
        const studDy = ((y % 32) - 16) / 16;
        const stud = studDx * studDx + studDy * studDy < 0.24;
        const base = 30 + n1 * 14 + (stud ? 8 : 0);
        r = base;
        g = base + 5;
        b = base + 12;
        h = tileEdge ? 55 : stud ? 195 : 140 + n2 * 15;
        rg = tileEdge ? 230 : stud ? 120 : 155 + n1 * 45;
      } else if (biome === 'main_corridor') {
        // Grimy poured concrete slabs + reflective wet puddles catching lights!
        const seam = x % 256 < 5 || y % 256 < 5;
        const wet = puddleNoise > 0.62;
        const wetEdge = puddleNoise > 0.58 && puddleNoise <= 0.62;
        const shade = (seam ? 14 : 34 + n1 * 24 + (n2 - 0.5) * 14) * (wet ? 0.68 : 1.0);
        r = shade;
        g = shade + 4;
        b = shade + 9;
        h = seam ? 40 : wet ? 132 : 142 + (n2 - 0.5) * 45;
        rg = seam ? 245 : wet ? 22 : wetEdge ? 95 : 195 + n1 * 42;
      } else if (biome === 'storage_room') {
        // Worn raw industrial concrete with rust stains & expansion cracks
        const seam = x % 128 < 4 || y % 256 < 4;
        const rust = Math.max(0, n1 - 0.58) * 2.2;
        const base = seam ? 16 : 38 + n2 * 22;
        r = base + rust * 42;
        g = base + 3 + rust * 18;
        b = base + 4;
        h = seam ? 48 : 135 + (n2 - 0.5) * 58;
        rg = seam ? 240 : 210 + n1 * 35;
      } else if (biome === 'generator_bay') {
        // Industrial diamond-plate steel flooring + glossy oil sheen patches
        const cellX = (x % 32) / 32 - 0.5;
        const cellY = (y % 32) / 32 - 0.5;
        const alt = ((Math.floor(x / 32) + Math.floor(y / 32)) & 1) === 0;
        const rx = alt ? cellX + cellY : cellX - cellY;
        const ry = alt ? cellY - cellX : cellX + cellY;
        const diamond = Math.abs(rx) < 0.28 && Math.abs(ry) < 0.09;
        const oil = puddleNoise > 0.61;
        const base = (diamond ? 68 : 42) + (n1 - 0.5) * 20;
        r = base * (oil ? 0.65 : 1.0);
        g = (base + 3) * (oil ? 0.68 : 1.0);
        b = (base + 8) * (oil ? 0.78 : 1.0);
        h = diamond ? 235 : 110 + n2 * 20;
        rg = oil ? 26 : diamond ? 95 : 145 + n1 * 50;
      } else {
        // Research Lab: sterile bright-slate ceramic containment tiles with subtle grime & cracks
        const seam = x % 128 < 3 || y % 128 < 3;
        const crack = Math.abs(n1 - 0.5) < 0.012 && n2 > 0.48;
        const base = seam || crack ? 22 : 68 + n1 * 18;
        r = base - 4;
        g = base + 5;
        b = base + 12;
        h = seam ? 45 : crack ? 70 : 165 + n2 * 12;
        rg = seam ? 230 : 88 + n1 * 55;
      }

      const idx = (y * size + x) * 4;
      dImg.data[idx] = Math.max(0, Math.min(255, Math.round(r)));
      dImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      dImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      dImg.data[idx + 3] = 255;

      const hv = Math.max(0, Math.min(255, Math.round(h)));
      hImg.data[idx] = hv;
      hImg.data[idx + 1] = hv;
      hImg.data[idx + 2] = hv;
      hImg.data[idx + 3] = 255;

      const rv = Math.max(12, Math.min(255, Math.round(rg)));
      rImg.data[idx] = rv;
      rImg.data[idx + 1] = rv;
      rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;
    }
  }

  diff.ctx.putImageData(dImg, 0, 0);
  height.ctx.putImageData(hImg, 0, 0);
  rough.ctx.putImageData(rImg, 0, 0);

  // Add weathered hazard lane markings on Corridor / Generator Bay edges
  if (biome === 'generator_bay') {
    diff.ctx.save();
    diff.ctx.fillStyle = 'rgba(217, 119, 6, 0.35)';
    diff.ctx.fillRect(0, 0, size, 12);
    diff.ctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
    for (let sx = -size; sx < size * 2; sx += 36) {
      diff.ctx.beginPath();
      diff.ctx.moveTo(sx, 0);
      diff.ctx.lineTo(sx + 18, 0);
      diff.ctx.lineTo(sx + 6, 12);
      diff.ctx.lineTo(sx - 12, 12);
      diff.ctx.closePath();
      diff.ctx.fill();
    }
    diff.ctx.restore();
  }

  const map = finalizeTexture(new THREE.CanvasTexture(diff.canvas), 1, 1, true, anisotropy);
  const normal = heightCanvasToNormal(height.ctx, size, 2.8, 1, 1, anisotropy);
  const roughness = finalizeTexture(new THREE.CanvasTexture(rough.canvas), 1, 1, false, anisotropy);
  return { map, normal, roughness };
}

function buildBiomeWall(
  biome: RoomBiomeId,
  size: number,
  anisotropy: number,
  seed: number,
): {
  map: THREE.CanvasTexture;
  normal: THREE.DataTexture;
  roughness: THREE.CanvasTexture;
} {
  const diff = makeCanvas(size);
  const height = makeCanvas(size);
  const rough = makeCanvas(size);

  const dImg = diff.ctx.createImageData(size, size);
  const hImg = height.ctx.createImageData(size, size);
  const rImg = rough.ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const grime = tileableFbm2D(u, v, 5, 4, seed + 17);
      const micro = tileableFbm2D(u, v, 20, 3, seed + 83);
      const drip = tileableFbm2D(u * 3.0, v * 0.4, 8, 3, seed + 131);

      // Ambient occlusion darkening near ceiling (v < 0.1) and floor (v > 0.85)
      const topAo = v < 0.12 ? 0.58 + (v / 0.12) * 0.42 : 1.0;
      const botAo = v > 0.82 ? 0.52 + ((1 - v) / 0.18) * 0.48 : 1.0;
      const ao = topAo * botAo;

      const panelSeam = x % 128 < 4;
      const horizontalTrim = y > size * 0.56 && y < size * 0.6;
      const kickplate = y > size * 0.85;
      const stripeBand = y > size * 0.81 && y <= size * 0.85;

      let r = 48;
      let g = 56;
      let b = 68;
      let h = 148 + (micro - 0.5) * 26;
      let rg = 185;

      if (biome === 'security_office') {
        // Brushed dark-slate metallic modular panels with warm brass-amber trim
        const brushed = tileableFbm2D(u * 0.4, v * 8, 12, 2, seed + 9);
        r = (42 + brushed * 16 + grime * 10) * ao;
        g = (49 + brushed * 18 + grime * 10) * ao;
        b = (62 + brushed * 20 + grime * 10) * ao;
        rg = 128 + grime * 48;
        if (stripeBand) {
          r = 165 * ao;
          g = 115 * ao;
          b = 42 * ao;
          rg = 105;
        }
      } else if (biome === 'main_corridor') {
        // Stained bunker concrete + industrial hazard dado stripe
        const stain = drip > 0.62 && v > 0.15 ? 0.72 : 1.0;
        r = (50 + grime * 20 + (micro - 0.5) * 14) * ao * stain;
        g = (56 + grime * 21 + (micro - 0.5) * 14) * ao * stain;
        b = (66 + grime * 22 + (micro - 0.5) * 14) * ao * stain;
        rg = 205 + micro * 35;
        if (stripeBand) {
          const diag = ((x + y) >> 4) & 1;
          r = (diag ? 195 : 26) * ao;
          g = (diag ? 142 : 28) * ao;
          b = (diag ? 34 : 32) * ao;
          rg = 135;
        }
      } else if (biome === 'storage_room') {
        // Corrugated steel wall ribs + rust blotches
        const rib = Math.sin(u * Math.PI * 32) * 0.5 + 0.5;
        const rust = Math.max(0, grime - 0.52) * 2.1;
        r = (42 + rib * 22 + rust * 54) * ao;
        g = (46 + rib * 22 + rust * 20) * ao;
        b = (54 + rib * 24) * ao;
        h = 90 + rib * 120 + (micro - 0.5) * 22;
        rg = 130 + rust * 95;
      } else if (biome === 'generator_bay') {
        // Heavy dark soot-stained riveted steel bulkhead + orange warning stripe
        const soot = Math.max(0, 1 - v * 1.6) * grime * 0.45;
        r = (48 + micro * 16) * (1 - soot) * ao;
        g = (47 + micro * 15) * (1 - soot) * ao;
        b = (52 + micro * 16) * (1 - soot) * ao;
        rg = 148 + grime * 70;
        if (stripeBand) {
          r = 195 * ao;
          g = 90 * ao;
          b = 30 * ao;
          rg = 115;
        }
      } else {
        // Research Lab: clean clinical ceramic-composite panels with cyan bio-strip
        const tileV = y % 128 < 3;
        r = (78 + grime * 14) * ao;
        g = (88 + grime * 16) * ao;
        b = (98 + grime * 18) * ao;
        rg = 102 + grime * 48;
        if (tileV) {
          r *= 0.55;
          g *= 0.55;
          b *= 0.55;
          h = 65;
        }
        if (stripeBand) {
          r = 38 * ao;
          g = 152 * ao;
          b = 178 * ao;
          rg = 85;
        }
      }

      if (panelSeam) {
        r *= 0.45;
        g *= 0.45;
        b *= 0.45;
        h = 42;
        rg = 235;
      } else if (horizontalTrim) {
        r *= 0.72;
        g *= 0.72;
        b *= 0.74;
        h = 205;
        rg = 120;
      } else if (kickplate) {
        r = (24 + micro * 10) * ao;
        g = (28 + micro * 11) * ao;
        b = (35 + micro * 12) * ao;
        h = 175;
        rg = 110;
      }

      const idx = (y * size + x) * 4;
      dImg.data[idx] = Math.max(0, Math.min(255, Math.round(r)));
      dImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      dImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      dImg.data[idx + 3] = 255;

      const hv = Math.max(0, Math.min(255, Math.round(h)));
      hImg.data[idx] = hv;
      hImg.data[idx + 1] = hv;
      hImg.data[idx + 2] = hv;
      hImg.data[idx + 3] = 255;

      const rv = Math.max(24, Math.min(255, Math.round(rg)));
      rImg.data[idx] = rv;
      rImg.data[idx + 1] = rv;
      rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;
    }
  }

  diff.ctx.putImageData(dImg, 0, 0);
  height.ctx.putImageData(hImg, 0, 0);
  rough.ctx.putImageData(rImg, 0, 0);

  // Add recessed panel rivets along seams
  for (let px = 0; px < size; px += 128) {
    for (const ry of [38, 160, 260, 390]) {
      for (const rx of [px + 12, px + 116]) {
        diff.ctx.fillStyle = '#64748b';
        diff.ctx.beginPath();
        diff.ctx.arc(rx, ry, 3.2, 0, Math.PI * 2);
        diff.ctx.fill();

        height.ctx.fillStyle = '#f0f0f0';
        height.ctx.beginPath();
        height.ctx.arc(rx, ry, 3.2, 0, Math.PI * 2);
        height.ctx.fill();
      }
    }
  }

  const map = finalizeTexture(new THREE.CanvasTexture(diff.canvas), 1, 1, true, anisotropy, true);
  const normal = heightCanvasToNormal(height.ctx, size, 3.0, 1, 1, anisotropy, true);
  const roughness = finalizeTexture(
    new THREE.CanvasTexture(rough.canvas),
    1,
    1,
    false,
    anisotropy,
    true,
  );
  return { map, normal, roughness };
}

function buildStencilDecal(
  header: string,
  subtext: string,
  accentColor: string,
  anisotropy: number,
): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(512);
  ctx.clearRect(0, 0, 512, 512);

  // Semi-transparent weathered industrial plate
  ctx.fillStyle = 'rgba(10, 15, 24, 0.78)';
  ctx.fillRect(18, 128, 476, 256);

  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 8;
  ctx.strokeRect(26, 136, 460, 240);

  // Top hazard bar
  ctx.fillStyle = accentColor;
  ctx.fillRect(26, 136, 460, 44);

  ctx.fillStyle = '#070a0f';
  ctx.font = 'bold 26px ui-monospace, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('FACILITY SUB-LEVEL 04', 256, 167);

  ctx.fillStyle = '#f1f5f9';
  ctx.font = 'bold 46px ui-monospace, Consolas, monospace';
  ctx.fillText(header, 256, 258);

  ctx.fillStyle = accentColor;
  ctx.font = 'bold 24px ui-monospace, Consolas, monospace';
  ctx.fillText(subtext, 256, 326);

  // Weathering scratches across decal
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  for (let i = 0; i < 60; i++) {
    const sx = (i * 89) % 480 + 16;
    const sy = (i * 53) % 240 + 132;
    ctx.fillRect(sx, sy, 14 + (i % 24), 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates deterministic 512x512 multi-biome PBR diffuse, Sobel normal, roughness,
 * bulkhead door, crate, ceiling, decal, CRT, and beam textures.
 */
export function createProceduralTextures(maxAnisotropy = 8): ProceduralTextureSet {
  const size = 512;
  const aniso = Math.max(1, Math.min(8, maxAnisotropy));

  const biomeIds: readonly RoomBiomeId[] = [
    'security_office',
    'main_corridor',
    'storage_room',
    'generator_bay',
    'research_lab',
  ];

  const biomes = {} as Record<RoomBiomeId, BiomePbrSet>;
  biomeIds.forEach((id, i) => {
    const fl = buildBiomeFloor(id, size, aniso, 1000 + i * 257);
    const wl = buildBiomeWall(id, size, aniso, 4000 + i * 257);
    biomes[id] = {
      floorMap: fl.map,
      floorNormal: fl.normal,
      floorRoughness: fl.roughness,
      wallMap: wl.map,
      wallNormal: wl.normal,
      wallRoughness: wl.roughness,
    };
  });

  // Ceiling industrial acoustic/metal coffer grid
  const ceilDiff = makeCanvas(256);
  const ceilHeight = makeCanvas(256);
  {
    const { ctx } = ceilDiff;
    const { ctx: hctx } = ceilHeight;
    ctx.fillStyle = '#141922';
    ctx.fillRect(0, 0, 256, 256);
    hctx.fillStyle = '#808080';
    hctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = '#090c12';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 120, 120);
    ctx.strokeRect(132, 4, 120, 120);
    ctx.strokeRect(4, 132, 120, 120);
    ctx.strokeRect(132, 132, 120, 120);

    hctx.strokeStyle = '#d8d8d8';
    hctx.lineWidth = 8;
    hctx.strokeRect(4, 4, 120, 120);
    hctx.strokeRect(132, 4, 120, 120);
    hctx.strokeRect(4, 132, 120, 120);
    hctx.strokeRect(132, 132, 120, 120);
  }
  const ceiling = finalizeTexture(new THREE.CanvasTexture(ceilDiff.canvas), 3, 3, true, aniso);
  const ceilingNormal = heightCanvasToNormal(ceilHeight.ctx, 256, 2.2, 3, 3, aniso);

  // Reinforced industrial crate (shared with Mimic so disguise is genuinely uncanny!)
  const crateDiff = makeCanvas(512);
  const crateHeight = makeCanvas(512);
  const crateRough = makeCanvas(512);
  {
    const { ctx } = crateDiff;
    const { ctx: hctx } = crateHeight;
    const { ctx: rctx } = crateRough;

    ctx.fillStyle = '#384352';
    ctx.fillRect(0, 0, 512, 512);
    hctx.fillStyle = '#909090';
    hctx.fillRect(0, 0, 512, 512);
    rctx.fillStyle = '#a8a8a8';
    rctx.fillRect(0, 0, 512, 512);

    // Scuff noise
    for (let i = 0; i < 2400; i++) {
      const sx = (i * 173) % 512;
      const sy = (i * 293) % 512;
      const tone = 44 + (i % 24);
      ctx.fillStyle = `rgb(${tone}, ${tone + 6}, ${tone + 14})`;
      ctx.fillRect(sx, sy, 4, 2);
    }

    // Recessed center panel + cross-bracing ribs
    ctx.strokeStyle = '#1f2630';
    ctx.lineWidth = 34;
    ctx.strokeRect(18, 18, 476, 476);
    hctx.strokeStyle = '#e8e8e8';
    hctx.lineWidth = 34;
    hctx.strokeRect(18, 18, 476, 476);
    rctx.strokeStyle = '#686868';
    rctx.lineWidth = 34;
    rctx.strokeRect(18, 18, 476, 476);

    ctx.strokeStyle = '#252e3a';
    ctx.lineWidth = 24;
    ctx.beginPath();
    ctx.moveTo(40, 40);
    ctx.lineTo(472, 472);
    ctx.moveTo(472, 40);
    ctx.lineTo(40, 472);
    ctx.stroke();

    hctx.strokeStyle = '#d4d4d4';
    hctx.lineWidth = 24;
    hctx.beginPath();
    hctx.moveTo(40, 40);
    hctx.lineTo(472, 472);
    hctx.moveTo(472, 40);
    hctx.lineTo(40, 472);
    hctx.stroke();

    // Caution stencil label
    ctx.fillStyle = '#d97706';
    ctx.fillRect(156, 224, 200, 64);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 26px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('SUPPLY-04', 256, 265);

    // Corner rivets
    for (const rx of [42, 470]) {
      for (const ry of [42, 470]) {
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.arc(rx, ry, 9, 0, Math.PI * 2);
        ctx.fill();
        hctx.fillStyle = '#ffffff';
        hctx.beginPath();
        hctx.arc(rx, ry, 9, 0, Math.PI * 2);
        hctx.fill();
      }
    }
  }
  const crate = finalizeTexture(new THREE.CanvasTexture(crateDiff.canvas), 1, 1, true, aniso);
  const crateNormal = heightCanvasToNormal(crateHeight.ctx, 512, 2.8, 1, 1, aniso);
  const crateRoughness = finalizeTexture(
    new THREE.CanvasTexture(crateRough.canvas),
    1,
    1,
    false,
    aniso,
  );

  // Armored Steel Bulkhead Door PBR maps
  const doorDiff = makeCanvas(512);
  const doorHeight = makeCanvas(512);
  const doorRough = makeCanvas(512);
  {
    const { ctx } = doorDiff;
    const { ctx: hctx } = doorHeight;
    const { ctx: rctx } = doorRough;

    ctx.fillStyle = '#3c4c5f';
    ctx.fillRect(0, 0, 512, 512);
    hctx.fillStyle = '#888888';
    hctx.fillRect(0, 0, 512, 512);
    rctx.fillStyle = '#888888';
    rctx.fillRect(0, 0, 512, 512);

    // Brushed vertical metal sheen + grime at bottom
    for (let i = 0; i < 900; i++) {
      const sx = (i * 97) % 512;
      const sy = (i * 193) % 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(sx, sy, 2, 46);
    }

    // Recessed top & bottom steel armor panels
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 18;
    ctx.strokeRect(44, 40, 424, 180);
    ctx.strokeRect(44, 260, 424, 210);
    hctx.strokeStyle = '#404040';
    hctx.lineWidth = 18;
    hctx.strokeRect(44, 40, 424, 180);
    hctx.strokeRect(44, 260, 424, 210);

    // Yellow-black caution kick strip
    ctx.fillStyle = '#b45309';
    ctx.fillRect(44, 420, 424, 34);
    ctx.fillStyle = '#0f172a';
    for (let sx = 44; sx < 468; sx += 36) {
      ctx.fillRect(sx, 420, 18, 34);
    }

    // Rivet line
    for (let ry = 36; ry <= 476; ry += 55) {
      for (const rx of [22, 490]) {
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.arc(rx, ry, 5, 0, Math.PI * 2);
        ctx.fill();
        hctx.fillStyle = '#ffffff';
        hctx.beginPath();
        hctx.arc(rx, ry, 5, 0, Math.PI * 2);
        hctx.fill();
      }
    }
  }
  const door = finalizeTexture(new THREE.CanvasTexture(doorDiff.canvas), 1, 1, true, aniso);
  const doorNormal = heightCanvasToNormal(doorHeight.ctx, 512, 2.8, 1, 1, aniso);
  const doorRoughness = finalizeTexture(
    new THREE.CanvasTexture(doorRough.canvas),
    1,
    1,
    false,
    aniso,
  );

  // Fallback static CRT Screen (replaced dynamically in-scene by LiveCrtScreenTexture)
  const crtRes = makeCanvas(256);
  {
    const { ctx } = crtRes;
    ctx.fillStyle = '#041218';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#0e7490';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 236, 236);
    ctx.fillStyle = '#22d3ee';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('POWER GRID OS', 24, 46);
  }
  const crtScreen = new THREE.CanvasTexture(crtRes.canvas);
  crtScreen.colorSpace = THREE.SRGBColorSpace;

  // Volumetric Flashlight Beam Gradient
  const beamRes = makeCanvas(128);
  {
    const { ctx } = beamRes;
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0.0, 'rgba(255, 246, 224, 0.32)');
    grad.addColorStop(0.28, 'rgba(230, 242, 255, 0.14)');
    grad.addColorStop(0.7, 'rgba(200, 228, 255, 0.04)');
    grad.addColorStop(1.0, 'rgba(200, 228, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const beamGradient = new THREE.CanvasTexture(beamRes.canvas);

  const decals: FacilityDecalTextures = {
    sectorSecurity: buildStencilDecal('SECURITY', 'SECTOR 01 — COMMAND', '#f59e0b', aniso),
    sectorCorridor: buildStencilDecal('CORRIDOR', 'CENTRAL ACCESS', '#38bdf8', aniso),
    highVoltage: buildStencilDecal('HIGH VOLTAGE', 'GENERATOR & BREAKER', '#f97316', aniso),
    bioLab: buildStencilDecal('RESEARCH LAB', 'KEYCARD REQUIRED', '#22d3ee', aniso),
    storageBay: buildStencilDecal('STORAGE BAY', 'LOW CLEARANCE DUCT', '#eab308', aniso),
  };

  const corridor = biomes.main_corridor;

  return {
    floor: corridor.floorMap,
    floorNormal: corridor.floorNormal,
    floorRoughness: corridor.floorRoughness,
    wall: corridor.wallMap,
    wallNormal: corridor.wallNormal,
    wallRoughness: corridor.wallRoughness,
    ceiling,
    ceilingNormal,
    crate,
    crateNormal,
    crateRoughness,
    door,
    doorNormal,
    doorRoughness,
    crtScreen,
    beamGradient,
    biomes,
    decals,
    dispose: () => {
      for (const id of biomeIds) {
        const b = biomes[id];
        b.floorMap.dispose();
        b.floorNormal.dispose();
        b.floorRoughness.dispose();
        b.wallMap.dispose();
        b.wallNormal.dispose();
        b.wallRoughness.dispose();
      }
      ceiling.dispose();
      ceilingNormal.dispose();
      crate.dispose();
      crateNormal.dispose();
      crateRoughness.dispose();
      door.dispose();
      doorNormal.dispose();
      doorRoughness.dispose();
      crtScreen.dispose();
      beamGradient.dispose();
      decals.sectorSecurity.dispose();
      decals.sectorCorridor.dispose();
      decals.highVoltage.dispose();
      decals.bioLab.dispose();
      decals.storageBay.dispose();
    },
  };
}
