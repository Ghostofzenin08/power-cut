import { describe, expect, it } from 'vitest';
import { Flashlight } from '../src/lighting/flashlight';
import { sanitizeSettings } from '../src/ui/settings';
import { TutorialManager } from '../src/ui/tutorialManager';

describe('Settings, Accessibility & Tutorial', () => {
  it('sanitizes and clamps settings safely', () => {
    const clean = sanitizeSettings({
      quality: 'high',
      sensitivity: 99,
      volume: -15,
      subtitles: false,
      reducedMotion: true,
      flickerReduction: true,
    });

    expect(clean.quality).toBe('high');
    expect(clean.sensitivity).toBe(2.5);
    expect(clean.volume).toBe(0);
    expect(clean.subtitles).toBe(false);
    expect(clean.reducedMotion).toBe(true);
    expect(clean.flickerReduction).toBe(true);
  });

  it('prevents rapid strobing on low battery when flickerReduction is enabled', () => {
    const flash = new Flashlight({ maxBattery: 10, drainPerSecond: 1, flickerThreshold: 5 });
    flash.flickerReduction = true;
    flash.setEnabled(true);

    // Drain into low-battery threshold
    for (let i = 0; i < 420; i++) {
      flash.update(1 / 60);
      if (flash.batteryLevel > 0) {
        expect(flash.intensity).toBeGreaterThanOrEqual(0.35);
      }
    }
  });

  it('advances TutorialManager through Night 1 onboarding steps', () => {
    const tut = new TutorialManager(true);
    expect(tut.getStepIndex()).toBe(0);
    expect(tut.getCurrentPrompt()).toContain('WASD');

    tut.update(1, { moved: true, usedFlashlight: true, interacted: false, frozeEntity: false });
    expect(tut.getStepIndex()).toBe(1);

    tut.update(1, { moved: true, usedFlashlight: true, interacted: true, frozeEntity: false });
    expect(tut.getStepIndex()).toBe(2);
    expect(tut.getCurrentPrompt()).toContain('freeze in light');

    tut.update(1, { moved: true, usedFlashlight: true, interacted: true, frozeEntity: true });
    expect(tut.getStepIndex()).toBe(3);
  });
});
