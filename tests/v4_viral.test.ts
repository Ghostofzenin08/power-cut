import { describe, expect, it } from 'vitest';
import { NoiseSystem } from '../src/ai/noiseSystem';
import { MicNoiseMeter } from '../src/audio/micDetector';
import { selectBestRecorderSlot } from '../src/core/clipRecorder';
import { Stalker } from '../src/entities/stalker';
import type { FlashlightBeam } from '../src/lighting/lightStateManager';
import { sanitizeSettings } from '../src/ui/settings';
import { createPhase1TestLevel, toggleDoor } from '../src/world/levelData';
import { FACILITY_UV_SECRETS } from '../src/world/uvSecrets';

describe('v4.0 Viral Bodycam, Real-Mic, Flicker-Snap & Clip Recorder', () => {
  it('MicNoiseMeter ignores ambient room noise and triggers voice alerts on loud spikes', () => {
    const meter = new MicNoiseMeter({ noiseFloor: 0.03, triggerThreshold: 0.25, cooldownSeconds: 0.5 });

    // Quiet background noise stays below threshold
    const quiet = meter.evaluate(0.015, 0.016);
    expect(quiet.triggered).toBe(false);
    expect(quiet.decibels).toBeLessThan(45);

    // Sudden gasp / shout triggers alert with wide radius and tracks peak dB
    const loud = meter.evaluate(0.28, 0.016);
    expect(loud.triggered).toBe(true);
    expect(loud.noiseRadius).toBeGreaterThan(14);
    expect(meter.getPeakDecibels()).toBeGreaterThan(75);

    // Cooldown prevents spamming consecutive ticks
    const immediateRepeat = meter.evaluate(0.28, 0.016);
    expect(immediateRepeat.triggered).toBe(false);

    // After cooldown expires, another spike triggers cleanly
    const afterCooldown = meter.evaluate(0.28, 0.6);
    expect(afterCooldown.triggered).toBe(true);
  });

  it('NoiseSystem accepts voice events and attracts listeners within range', () => {
    const noise = new NoiseSystem();
    noise.emit({ x: 0, y: 0, z: 1 }, 18, 'voice', 1.3, 5.0);

    const heard = noise.queryLoudestHeard({ x: 0, y: 0, z: -12 });
    expect(heard?.kind).toBe('voice');
    expect(heard?.radius).toBe(18);
  });

  it('Stalker cycles contorted freeze poses and fires a darkness flicker snap-lunge when light cuts', () => {
    const level = createPhase1TestLevel();
    for (const room of level.rooms) {
      level.lightState.setRoomLightEnabled(room.id, false);
    }
    toggleDoor(level, 'door_security');

    const stalker = new Stalker({ x: 5, z: -6 }, { retreatAfterLitSeconds: 5.5 });
    const playerPos = { x: 0, y: 0, z: -6 };
    const onBeam: FlashlightBeam = {
      active: true,
      origin: playerPos,
      direction: { x: 1, y: 0, z: 0 },
      range: 14,
      cosHalfAngle: Math.cos((20 * Math.PI) / 180),
      intensity: 1,
    };
    const offBeam: FlashlightBeam = { ...onBeam, active: false, intensity: 0 };

    // First freeze locks pose #1
    stalker.update(1 / 60, playerPos, level.navGrid, level.lightState, onBeam);
    const pose1 = stalker.getSnapshot().frozenPoseIndex;
    expect(stalker.getSnapshot().state).toBe('frozen');

    // Light cuts off -> darkness flicker snap-lunge activates immediately
    stalker.update(1 / 60, playerPos, level.navGrid, level.lightState, offBeam);
    expect(stalker.getSnapshot().state).toBe('hunt');
    expect(stalker.getSnapshot().flickerBurstActive).toBe(true);

    // Light flickers back on -> locks into a NEW contorted pose
    stalker.update(1 / 60, playerPos, level.navGrid, level.lightState, onBeam);
    const pose2 = stalker.getSnapshot().frozenPoseIndex;
    expect(pose2).not.toBe(pose1);
    expect(stalker.getSnapshot().flickerBurstActive).toBe(false);
  });

  it('selectBestRecorderSlot prefers valid 4-8s active ping-pong windows', () => {
    expect(
      selectBestRecorderSlot([
        { active: true, elapsedSeconds: 1.2 },
        { active: true, elapsedSeconds: 5.4 },
      ]),
    ).toBe(1);

    expect(
      selectBestRecorderSlot([
        { active: true, elapsedSeconds: 6.1 },
        { active: true, elapsedSeconds: 2.0 },
      ]),
    ).toBe(0);

    expect(
      selectBestRecorderSlot([
        { active: false, elapsedSeconds: 0 },
        { active: false, elapsedSeconds: 0 },
      ]),
    ).toBe(-1);
  });

  it('sanitizeSettings defaults bodycamMode ON and micEnabled OFF while respecting toggles', () => {
    const defaults = sanitizeSettings({});
    expect(defaults.bodycamMode).toBe(true);
    expect(defaults.micEnabled).toBe(false);

    const toggled = sanitizeSettings({ bodycamMode: false, micEnabled: true });
    expect(toggled.bodycamMode).toBe(false);
    expect(toggled.micEnabled).toBe(true);
  });

  it('UV wall secrets contain zero keyboard prompt brackets for diegetic realism', () => {
    for (const secret of FACILITY_UV_SECRETS) {
      for (const line of secret.lines) {
        expect(line).not.toMatch(/\[[A-Z0-9]+\]/);
      }
    }
  });
});
