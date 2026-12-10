import type { FlashlightBeam } from '../lighting/lightStateManager';
import type { Vec3Like } from './collision';

export interface CctvCameraDef {
  id: string;
  code: string;
  label: string;
  roomId: string;
  position: Vec3Like;
  lookAt: Vec3Like;
}

export const FACILITY_CCTV_CAMERAS: readonly CctvCameraDef[] = [
  {
    id: 'cam_corridor',
    code: 'CAM 01',
    label: 'Main Corridor',
    roomId: 'main_corridor',
    position: { x: -7.2, y: 2.95, z: -4.4 },
    lookAt: { x: 2.5, y: 0.9, z: -6.2 },
  },
  {
    id: 'cam_storage',
    code: 'CAM 02',
    label: 'Storage Room',
    roomId: 'storage_room',
    position: { x: -8.5, y: 2.95, z: -9.4 },
    lookAt: { x: -12.2, y: 0.8, z: -4.2 },
  },
  {
    id: 'cam_generator',
    code: 'CAM 03',
    label: 'Generator Bay',
    roomId: 'generator_bay',
    position: { x: 8.5, y: 2.95, z: -9.4 },
    lookAt: { x: 11.8, y: 0.9, z: -4.5 },
  },
  {
    id: 'cam_lab',
    code: 'CAM 04',
    label: 'Research Lab',
    roomId: 'research_lab',
    position: { x: -5.4, y: 2.95, z: -15.4 },
    lookAt: { x: 1.5, y: 0.9, z: -10.5 },
  },
];

/**
 * Pure simulation for the Security Terminal's 4-camera CCTV & IR floodlight system.
 */
export class CctvSystem {
  readonly cameras: readonly CctvCameraDef[];
  private active = false;
  private currentIndex = 0;
  private irFloodlightOn = true;

  constructor(cameras: readonly CctvCameraDef[] = FACILITY_CCTV_CAMERAS) {
    this.cameras = cameras;
  }

  isActive(): boolean {
    return this.active;
  }

  isIrFloodlightOn(): boolean {
    return this.active && this.irFloodlightOn;
  }

  open(terminalPowered: boolean): boolean {
    if (!terminalPowered || this.cameras.length === 0) return false;
    this.active = true;
    return true;
  }

  close(): void {
    this.active = false;
  }

  nextCamera(): CctvCameraDef {
    this.currentIndex = (this.currentIndex + 1) % this.cameras.length;
    return this.getCurrentCamera();
  }

  prevCamera(): CctvCameraDef {
    this.currentIndex = (this.currentIndex - 1 + this.cameras.length) % this.cameras.length;
    return this.getCurrentCamera();
  }

  selectCamera(index: number): CctvCameraDef {
    this.currentIndex = Math.max(0, Math.min(this.cameras.length - 1, index));
    return this.getCurrentCamera();
  }

  toggleIrFloodlight(): boolean {
    this.irFloodlightOn = !this.irFloodlightOn;
    return this.irFloodlightOn;
  }

  getCurrentCamera(): CctvCameraDef {
    const cam = this.cameras[this.currentIndex];
    if (!cam) {
      throw new Error('No CCTV cameras configured');
    }
    return cam;
  }

  /**
   * Returns a FlashlightBeam representing the active CCTV camera's IR floodlight,
   * allowing the player to remotely reveal & freeze entities in that room.
   */
  getActiveIrBeam(): FlashlightBeam | undefined {
    if (!this.active || !this.irFloodlightOn) return undefined;
    const cam = this.getCurrentCamera();
    const dx = cam.lookAt.x - cam.position.x;
    const dy = cam.lookAt.y - cam.position.y;
    const dz = cam.lookAt.z - cam.position.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    return {
      active: true,
      origin: cam.position,
      direction: { x: dx / len, y: dy / len, z: dz / len },
      range: 15,
      cosHalfAngle: Math.cos((36 * Math.PI) / 180),
      intensity: 1.0,
    };
  }
}
