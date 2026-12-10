import * as THREE from 'three';
import { heightBufferToNormalRGBA } from './normalMapMath';

export interface ProceduralTextureSet {
  floor: THREE.CanvasTexture;
  floorNormal: THREE.DataTexture;
  floorRoughness: THREE.CanvasTexture;
  wall: THREE.CanvasTexture;
  wallNormal: THREE.DataTexture;
  crate: THREE.CanvasTexture;
  crateNormal: THREE.DataTexture;
  crtScreen: THREE.CanvasTexture;
  beamGradient: THREE.CanvasTexture;
  dispose: () => void;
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

function createNormalDataTexture(
  ctx: CanvasRenderingContext2D,
  size: number,
  strength: number,
  repeatX: number,
  repeatY: number,
): THREE.DataTexture {
  const img = ctx.getImageData(0, 0, size, size).data;
  const heights = new Uint8ClampedArray(size * size);
  for (let i = 0; i < size * size; i++) {
    const r = img[i * 4] ?? 0;
    const g = img[i * 4 + 1] ?? 0;
    const b = img[i * 4 + 2] ?? 0;
    heights[i] = Math.round((r + g + b) / 3);
  }
  const normalRgba = heightBufferToNormalRGBA(heights, size, strength);
  const tex = new THREE.DataTexture(normalRgba, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates deterministic procedural diffuse, normal, roughness, CRT, and beam textures.
 */
export function createProceduralTextures(): ProceduralTextureSet {
  // 1. Industrial tiled concrete floor + normal + roughness
  const floorRes = makeCanvas(256);
  {
    const { ctx } = floorRes;
    ctx.fillStyle = '#1d222b';
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 1100; i++) {
      const x = (i * 73) % 256;
      const y = (i * 137) % 256;
      const shade = 20 + (i % 18);
      ctx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 10})`;
      ctx.fillRect(x, y, 3, 3);
    }

    ctx.strokeStyle = '#0c0f14';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 124, 124);
    ctx.strokeRect(130, 2, 124, 124);
    ctx.strokeRect(2, 130, 124, 124);
    ctx.strokeRect(130, 130, 124, 124);
  }
  const floor = new THREE.CanvasTexture(floorRes.canvas);
  floor.wrapS = THREE.RepeatWrapping;
  floor.wrapT = THREE.RepeatWrapping;
  floor.repeat.set(6, 6);
  floor.colorSpace = THREE.SRGBColorSpace;
  const floorNormal = createNormalDataTexture(floorRes.ctx, 256, 2.2, 6, 6);

  const floorRoughRes = makeCanvas(256);
  {
    const { ctx } = floorRoughRes;
    ctx.fillStyle = '#c8c8c8';
    ctx.fillRect(0, 0, 256, 256);
    // Subtle damp patches (darker = glossier)
    ctx.fillStyle = '#707070';
    ctx.beginPath();
    ctx.ellipse(90, 140, 44, 28, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(200, 60, 30, 22, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  const floorRoughness = new THREE.CanvasTexture(floorRoughRes.canvas);
  floorRoughness.wrapS = THREE.RepeatWrapping;
  floorRoughness.wrapT = THREE.RepeatWrapping;
  floorRoughness.repeat.set(6, 6);

  // 2. Facility wall paneling + normal
  const wallRes = makeCanvas(256);
  {
    const { ctx } = wallRes;
    ctx.fillStyle = '#2a323f';
    ctx.fillRect(0, 0, 256, 256);

    ctx.fillStyle = '#1b2029';
    for (let x = 0; x < 256; x += 64) {
      ctx.fillRect(x, 0, 4, 256);
    }

    ctx.fillStyle = '#1e242f';
    ctx.fillRect(0, 146, 256, 10);

    ctx.fillStyle = '#151920';
    ctx.fillRect(0, 220, 256, 36);
    ctx.fillStyle = '#6e5224';
    ctx.fillRect(0, 214, 256, 6);
  }
  const wall = new THREE.CanvasTexture(wallRes.canvas);
  wall.wrapS = THREE.RepeatWrapping;
  wall.wrapT = THREE.ClampToEdgeWrapping;
  wall.repeat.set(2, 1);
  wall.colorSpace = THREE.SRGBColorSpace;
  const wallNormal = createNormalDataTexture(wallRes.ctx, 256, 2.5, 2, 1);

  // 3. Reinforced industrial crate + normal
  const crateRes = makeCanvas(256);
  {
    const { ctx } = crateRes;
    ctx.fillStyle = '#3b4453';
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = '#222833';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, 238, 238);

    ctx.beginPath();
    ctx.moveTo(20, 20);
    ctx.lineTo(236, 236);
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    for (const rx of [24, 232]) {
      for (const ry of [24, 232]) {
        ctx.beginPath();
        ctx.arc(rx, ry, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const crate = new THREE.CanvasTexture(crateRes.canvas);
  crate.colorSpace = THREE.SRGBColorSpace;
  const crateNormal = createNormalDataTexture(crateRes.ctx, 256, 2.4, 1, 1);

  // 4. Diegetic CRT Terminal Screen
  const crtRes = makeCanvas(256);
  {
    const { ctx } = crtRes;
    ctx.fillStyle = '#06141b';
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = '#0e7490';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 236, 236);

    ctx.fillStyle = '#22d3ee';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('POWER GRID OS', 24, 46);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '13px monospace';
    ctx.fillText('STATUS: ONLINE', 24, 78);
    ctx.fillText('LOAD:   ACTIVE', 24, 100);
    ctx.fillText('SECTORS: 5', 24, 122);

    // Waveform bar graph
    ctx.fillStyle = '#0891b2';
    for (let i = 0; i < 12; i++) {
      const h = 24 + ((i * 29) % 48);
      ctx.fillRect(24 + i * 17, 215 - h, 11, h);
    }

    // Subtle CRT scanlines
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    for (let y = 0; y < 256; y += 4) {
      ctx.fillRect(0, y, 256, 2);
    }
  }
  const crtScreen = new THREE.CanvasTexture(crtRes.canvas);
  crtScreen.colorSpace = THREE.SRGBColorSpace;

  // 5. Volumetric Flashlight Beam Gradient
  const beamRes = makeCanvas(128);
  {
    const { ctx } = beamRes;
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0.0, 'rgba(255, 245, 220, 0.35)');
    grad.addColorStop(0.35, 'rgba(255, 240, 200, 0.14)');
    grad.addColorStop(1.0, 'rgba(255, 240, 200, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const beamGradient = new THREE.CanvasTexture(beamRes.canvas);

  return {
    floor,
    floorNormal,
    floorRoughness,
    wall,
    wallNormal,
    crate,
    crateNormal,
    crtScreen,
    beamGradient,
    dispose: () => {
      floor.dispose();
      floorNormal.dispose();
      floorRoughness.dispose();
      wall.dispose();
      wallNormal.dispose();
      crate.dispose();
      crateNormal.dispose();
      crtScreen.dispose();
      beamGradient.dispose();
    },
  };
}
