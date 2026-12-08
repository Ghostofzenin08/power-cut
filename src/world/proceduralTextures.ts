import * as THREE from 'three';

export interface ProceduralTextureSet {
  floor: THREE.CanvasTexture;
  wall: THREE.CanvasTexture;
  crate: THREE.CanvasTexture;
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

/**
 * Generates deterministic procedural textures for floors, walls, and industrial crates.
 */
export function createProceduralTextures(): ProceduralTextureSet {
  // 1. Industrial tiled concrete floor
  const floorRes = makeCanvas(256);
  {
    const { ctx } = floorRes;
    ctx.fillStyle = '#1b2028';
    ctx.fillRect(0, 0, 256, 256);

    // Subtle noise speckles
    for (let i = 0; i < 900; i++) {
      const x = (i * 73) % 256;
      const y = (i * 137) % 256;
      const shade = 22 + (i % 16);
      ctx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 10})`;
      ctx.fillRect(x, y, 3, 3);
    }

    // Tile grid seams
    ctx.strokeStyle = '#0e1116';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, 125, 125);
    ctx.strokeRect(129.5, 1.5, 125, 125);
    ctx.strokeRect(1.5, 129.5, 125, 125);
    ctx.strokeRect(129.5, 129.5, 125, 125);
  }
  const floor = new THREE.CanvasTexture(floorRes.canvas);
  floor.wrapS = THREE.RepeatWrapping;
  floor.wrapT = THREE.RepeatWrapping;
  floor.repeat.set(6, 6);
  floor.colorSpace = THREE.SRGBColorSpace;

  // 2. Facility wall paneling with baseboard trim
  const wallRes = makeCanvas(256);
  {
    const { ctx } = wallRes;
    ctx.fillStyle = '#29303c';
    ctx.fillRect(0, 0, 256, 256);

    // Vertical panel seams
    ctx.fillStyle = '#1e242e';
    for (let x = 0; x < 256; x += 64) {
      ctx.fillRect(x, 0, 4, 256);
    }

    // Horizontal mid-rail
    ctx.fillStyle = '#202630';
    ctx.fillRect(0, 148, 256, 10);

    // Lower baseboard + muted hazard stripe
    ctx.fillStyle = '#171b22';
    ctx.fillRect(0, 220, 256, 36);
    ctx.fillStyle = '#5c4722';
    ctx.fillRect(0, 214, 256, 6);
  }
  const wall = new THREE.CanvasTexture(wallRes.canvas);
  wall.wrapS = THREE.RepeatWrapping;
  wall.wrapT = THREE.ClampToEdgeWrapping;
  wall.repeat.set(2, 1);
  wall.colorSpace = THREE.SRGBColorSpace;

  // 3. Reinforced industrial crate
  const crateRes = makeCanvas(256);
  {
    const { ctx } = crateRes;
    ctx.fillStyle = '#3b4453';
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = '#252c37';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, 238, 238);

    // Diagonal brace
    ctx.beginPath();
    ctx.moveTo(20, 20);
    ctx.lineTo(236, 236);
    ctx.stroke();

    // Corner rivets
    ctx.fillStyle = '#64748b';
    const rivets = [24, 232];
    for (const rx of rivets) {
      for (const ry of rivets) {
        ctx.beginPath();
        ctx.arc(rx, ry, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const crate = new THREE.CanvasTexture(crateRes.canvas);
  crate.colorSpace = THREE.SRGBColorSpace;

  return {
    floor,
    wall,
    crate,
    dispose: () => {
      floor.dispose();
      wall.dispose();
      crate.dispose();
    },
  };
}
