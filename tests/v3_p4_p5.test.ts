import { describe, expect, it } from 'vitest';
import { AiDirector } from '../src/ai/aiDirector';
import { CameraDolly } from '../src/core/cameraDolly';
import { Lurker } from '../src/entities/lurker';
import { parseShiftUrlParams } from '../src/ui/incidentCardExport';
import { createFacilityLevel } from '../src/world/levelData';
import { computeUvVisibility } from '../src/world/uvSecrets';

describe('v3.0 Phase 4 & 5 — AI Director, Ceiling Lurker, UV Secrets, Dolly & Share Links', () => {
  it('AiDirector transitions deterministically across buildup -> peak -> sustain -> relief', () => {
    const dir = new AiDirector('pacing-seed');
    expect(dir.getPhase()).toBe('buildup');

    // Sustained high tension pushes buildup -> peak -> sustain -> relief
    const seen = new Set<string>([dir.getPhase()]);
    for (let i = 0; i < 65; i++) {
      const tick = dir.update(1.0, 0.85, false);
      seen.add(tick.phase);
    }
    expect(seen.has('peak')).toBe(true);
    expect(seen.has('sustain')).toBe(true);
    expect(seen.has('relief')).toBe(true);
  });

  it('Ceiling-Crawling Lurker starts inverted on ceiling in ambush and drops to floor when lunging', () => {
    const level = createFacilityLevel(2, 'ceiling-lurker-test', { lockDoors: false });
    for (const r of level.rooms) {
      level.lightState.setRoomLightEnabled(r.id, false);
    }

    const lurker = new Lurker({ x: -11.0, z: -6.0 });
    expect(lurker.getSnapshot().ceilingFraction).toBeCloseTo(1.0, 2);

    // Player walks within ambush radius -> Lurker triggers hunt and drops to floor!
    for (let i = 0; i < 20; i++) {
      lurker.update(1 / 60, { x: -11.0, y: 0, z: -4.0 }, level.navGrid, level.lightState);
    }
    const snap = lurker.getSnapshot();
    expect(snap.state).toBe('hunt');
    expect(snap.ceilingFraction ?? 1).toBeLessThan(0.5);
  });

  it('UV Secrets stay invisible under normal light and reveal when aimed at with UV beam', () => {
    const secret = { x: 0, y: 1.7, z: -7.8 };
    const origin = { x: 0, y: 1.65, z: -5.0 };
    const dirToward = { x: 0, y: 0, z: -1 };
    const dirAway = { x: 0, y: 0, z: 1 };

    expect(computeUvVisibility(secret, origin, dirToward, false)).toBe(0);
    expect(computeUvVisibility(secret, origin, dirAway, true)).toBe(0);
    expect(computeUvVisibility(secret, origin, dirToward, true)).toBeGreaterThan(0.5);
  });

  it('CameraDolly smoothly interpolates and fires completion callback', () => {
    const dolly = new CameraDolly();
    let done = false;
    dolly.start(
      { x: 0, y: 1.6, z: 2 },
      { x: 0, y: 1.6, z: 0 },
      { x: -2, y: 1.2, z: 1.9 },
      { x: -2.2, y: 1.15, z: 1.5 },
      0.3,
      () => {
        done = true;
      },
    );

    const mid = dolly.update(0.15);
    expect(mid.active).toBe(true);
    expect(mid.position.x).toBeCloseTo(-1.0, 1);

    const end = dolly.update(0.2);
    expect(end.finished).toBe(true);
    expect(done).toBe(true);
  });

  it('parses shareable shift URL params (?night=&seed=) safely', () => {
    const valid = parseShiftUrlParams('?night=3&seed=BLACKOUT99');
    expect(valid.night).toBe(3);
    expect(valid.seed).toBe('BLACKOUT99');

    const invalid = parseShiftUrlParams('?night=99&seed=   ');
    expect(invalid.night).toBeNull();
    expect(invalid.seed).toBeNull();
  });
});
