import * as THREE from 'three';

/**
 * Pure deterministic radial intensity function for a realistic tactical flashlight lens cookie.
 * Combines a bright collimator core, soft mid spill, subtle outer bezel ring, and micro optical variation.
 */
export function computeFlashlightCookieValue(nx: number, ny: number): number {
  const r = Math.hypot(nx, ny);
  if (r >= 1.0) return 0;

  // Bright central hot-spot collimator
  const core = Math.exp(-r * r * 7.2) * 0.92;
  // Wide smooth tactical spill
  const spill = Math.pow(Math.max(0, 1 - r), 1.35) * 0.56;
  // Subtle optical reflector corona ring near r = 0.68
  const ringDist = (r - 0.68) / 0.095;
  const ring = Math.exp(-ringDist * ringDist) * 0.14;
  // Gentle azimuthal reflector imperfection so beam looks optically real
  const angle = Math.atan2(ny, nx);
  const lensVariance = 1.0 + Math.sin(angle * 3.0 + r * 5.0) * 0.035;
  // Clean feathered bezel cutoff near edge
  const edgeFade = r > 0.82 ? Math.max(0, 1 - (r - 0.82) / 0.18) : 1.0;

  return Math.max(0, Math.min(1, (core + spill + ring) * lensVariance * edgeFade));
}

/**
 * Creates a procedural 256x256 tactical flashlight gobo/cookie texture for SpotLight.map.
 */
export function createFlashlightGoboTexture(size = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create 2D canvas context for flashlight gobo');
  }

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const half = size / 2;

  for (let y = 0; y < size; y++) {
    const ny = (y + 0.5 - half) / half;
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5 - half) / half;
      const v = computeFlashlightCookieValue(nx, ny);
      const r = Math.hypot(nx, ny);

      // Subtle warm center -> cooler outer lens edge chromatic shift
      const warmShift = Math.max(0, 1 - r * 1.15);
      const red = Math.min(255, Math.round(v * (255 * (0.94 + warmShift * 0.06))));
      const green = Math.min(255, Math.round(v * (248 * (0.95 + warmShift * 0.05))));
      const blue = Math.min(255, Math.round(v * (232 + r * 22)));

      const idx = (y * size + x) * 4;
      data[idx] = red;
      data[idx + 1] = green;
      data[idx + 2] = blue;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
