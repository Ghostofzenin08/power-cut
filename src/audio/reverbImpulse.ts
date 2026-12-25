/**
 * Deterministic stereo impulse-response sample generator for metallic industrial corridors.
 * Synthesizes early wall slapback reflections + exponentially decaying damped diffuse tail
 * so Web Audio ConvolverNode gives footsteps, doors, and entity sounds physical facility space.
 */
export function generateCorridorImpulseSamples(
  sampleRate: number,
  durationSeconds = 1.45,
): { left: Float32Array; right: Float32Array } {
  const length = Math.max(64, Math.floor(sampleRate * durationSeconds));
  const left = new Float32Array(length);
  const right = new Float32Array(length);

  // Deterministic LCG PRNG for reproducible stereo decorrelation
  let state = 0x51a7c3d9;
  const nextSigned = (): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return (state / 4294967295) * 2 - 1;
  };

  // Early industrial corridor slapback taps (in milliseconds)
  const earlyTaps: readonly [number, number, number][] = [
    [14, 0.52, 0.38],
    [29, 0.34, 0.48],
    [47, 0.41, 0.29],
    [71, 0.28, 0.35],
    [104, 0.22, 0.19],
  ];

  for (const [ms, gainL, gainR] of earlyTaps) {
    const idx = Math.floor((ms / 1000) * sampleRate);
    if (idx >= 0 && idx < length) {
      left[idx] = (left[idx] ?? 0) + gainL;
      right[idx] = (right[idx] ?? 0) + gainR;
    }
  }

  // Smooth one-pole lowpass damping on diffuse reverb tail (concrete + steel absorbs highs over time)
  let lpL = 0;
  let lpR = 0;
  for (let i = 0; i < length; i++) {
    const t = i / length;
    const decay = Math.pow(1 - t, 2.75) * 0.42;
    const alpha = 0.22 * (1 - t * 0.65);
    lpL += (nextSigned() - lpL) * alpha;
    lpR += (nextSigned() - lpR) * alpha;
    left[i] = Math.max(-1, Math.min(1, (left[i] ?? 0) + lpL * decay));
    right[i] = Math.max(-1, Math.min(1, (right[i] ?? 0) + lpR * decay));
  }

  return { left, right };
}
