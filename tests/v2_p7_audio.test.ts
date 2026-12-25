import { describe, expect, it } from 'vitest';
import { generateCorridorImpulseSamples } from '../src/audio/reverbImpulse';
import { computeAudioOcclusion, occlusionToCutoffHz } from '../src/audio/spatialMath';
import { createFacilityLevel, toggleDoor } from '../src/world/levelData';

describe('v2.0 Phase 7 — Spatial Audio Occlusion & Corridor Reverb IR', () => {
  it('generates bounded stereo corridor impulse response decaying smoothly to near-zero', () => {
    const ir = generateCorridorImpulseSamples(44100, 1.0);
    expect(ir.left.length).toBe(44100);
    expect(ir.right.length).toBe(44100);

    let maxPeak = 0;
    for (let i = 0; i < ir.left.length; i++) {
      maxPeak = Math.max(maxPeak, Math.abs(ir.left[i] ?? 0), Math.abs(ir.right[i] ?? 0));
    }
    expect(maxPeak).toBeGreaterThan(0.2);
    expect(maxPeak).toBeLessThanOrEqual(1.0);

    // Tail end should decay much quieter than early slapback reflections
    const tailMag = Math.abs(ir.left[ir.left.length - 10] ?? 0);
    expect(tailMag).toBeLessThan(0.05);
  });

  it('occludes audio through closed steel doors and opens up when doorway is opened', () => {
    const level = createFacilityLevel(1, 'audio-occ-test', { lockDoors: false });
    const inSecurity = { x: 0, y: 1.5, z: 0.5 };
    const inCorridor = { x: 0, y: 1.0, z: -5.5 };

    // Security door starts closed -> occluded!
    const occClosed = computeAudioOcclusion(inSecurity, inCorridor, level.colliders);
    expect(occClosed).toBeGreaterThan(0.5);
    expect(occlusionToCutoffHz(occClosed)).toBeLessThan(2000);

    // Open Security door -> direct acoustic path clears!
    toggleDoor(level, 'door_security');
    const occOpen = computeAudioOcclusion(inSecurity, inCorridor, level.colliders);
    expect(occOpen).toBe(0);
    expect(occlusionToCutoffHz(occOpen)).toBe(18000);
  });
});
