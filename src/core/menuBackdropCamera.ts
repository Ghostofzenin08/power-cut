import * as THREE from 'three';
import type { StalkerSnapshot } from '../entities/stalker';

export interface MenuBackdropResult {
  corridorDimFactor: number;
  stalkerCameo: StalkerSnapshot | null;
}

/**
 * Drives the Live 3D Cinematic Main Menu camera inside the Security Office,
 * framing the glowing CRT desk, server racks, dust motes, and the reinforced
 * Observation Window looking out into the flickering Main Corridor with a timed Stalker cameo.
 */
export class MenuBackdropCamera {
  private readonly lookTarget = new THREE.Vector3();

  update(
    camera: THREE.PerspectiveCamera,
    elapsedTime: number,
    reducedMotion: boolean,
    flickerReduction: boolean,
  ): MenuBackdropResult {
    const sway = reducedMotion ? 0 : Math.sin(elapsedTime * 0.24);
    const swayVert = reducedMotion ? 0 : Math.cos(elapsedTime * 0.31) * 0.08;

    // Positioned inside right-rear of Security Office so left menu rail leaves the
    // desk CRT, server racks, and north Observation Window gleaming across the right 60% of the screen.
    camera.position.set(1.95 + sway * 0.55, 1.56 + swayVert, 2.35 - Math.cos(elapsedTime * 0.19) * 0.22);
    this.lookTarget.set(-1.35 + sway * 0.25, 1.24, -3.9);
    camera.lookAt(this.lookTarget);

    // Periodic moody corridor fluorescent flicker & distant Stalker cameo outside the glass
    const cycle = elapsedTime % 14.0;
    let corridorDimFactor = 0.96;
    let stalkerCameo: StalkerSnapshot | null = null;

    if (cycle > 5.5 && cycle < 11.2) {
      const progress = (cycle - 5.5) / 5.7;
      // Brief eerie dip before the light snaps back on and freezes the Stalker right outside the glass!
      const isFrozenWindow = progress > 0.42 && progress < 0.78;
      if (!flickerReduction && progress > 0.36 && progress < 0.44) {
        corridorDimFactor = Math.sin(elapsedTime * 52) > 0 ? 0.95 : 0.08;
      } else if (progress <= 0.42) {
        corridorDimFactor = 0.18;
      } else {
        corridorDimFactor = 0.96;
      }

      const xPos = isFrozenWindow
        ? -2.25
        : progress <= 0.42
          ? -4.5 + (progress / 0.42) * 2.25
          : -2.25 - ((progress - 0.78) / 0.22) * 3.0;

      stalkerCameo = {
        id: 'menu_cameo_stalker',
        state: isFrozenWindow ? 'frozen' : 'hunt',
        x: xPos,
        y: 0,
        z: -5.35,
        yaw: isFrozenWindow ? Math.PI * 0.85 : progress <= 0.42 ? -Math.PI / 2 : Math.PI / 2,
        isLit: isFrozenWindow,
        frozenStutterPhase: elapsedTime * 42,
        frozenPoseIndex: Math.floor(elapsedTime / 14.0) % 6,
        flickerBurstActive: false,
        caughtPlayer: false,
      };
    }

    return { corridorDimFactor, stalkerCameo };
  }
}
