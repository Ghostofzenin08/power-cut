/**
 * Deterministic tileable 2D value noise & Fractal Brownian Motion (FBM)
 * for generating seamless procedural PBR diffuse, normal, roughness, and grime maps.
 */

function hash2D(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Tileable 2D value noise in [0, 1] with exact wrap period `(periodX, periodY)`.
 */
export function tileableValueNoise2D(
  x: number,
  y: number,
  periodX: number,
  periodY: number,
  seed: number,
): number {
  const px = Math.max(1, Math.floor(periodX));
  const py = Math.max(1, Math.floor(periodY));

  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = fade(x - x0);
  const fy = fade(y - y0);

  const ix0 = ((x0 % px) + px) % px;
  const iy0 = ((y0 % py) + py) % py;
  const ix1 = (ix0 + 1) % px;
  const iy1 = (iy0 + 1) % py;

  const v00 = hash2D(ix0, iy0, seed);
  const v10 = hash2D(ix1, iy0, seed);
  const v01 = hash2D(ix0, iy1, seed);
  const v11 = hash2D(ix1, iy1, seed);

  const top = lerp(v00, v10, fx);
  const bot = lerp(v01, v11, fx);
  return lerp(top, bot, fy);
}

/**
 * Multi-octave seamlessly tileable FBM in [0, 1] for UV coordinates `(u, v)` in [0, 1).
 */
export function tileableFbm2D(
  u: number,
  v: number,
  baseFreq: number,
  octaves = 4,
  seed = 1337,
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = Math.max(1, Math.round(baseFreq));

  for (let i = 0; i < octaves; i++) {
    sum += tileableValueNoise2D(u * freq, v * freq, freq, freq, seed + i * 97) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }

  return norm > 0 ? sum / norm : 0;
}
