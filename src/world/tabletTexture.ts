import * as THREE from 'three';
import type { PowerSnapshot } from '../power/powerGrid';
import type { Vec3Like } from './collision';
import type { LevelState } from './levelData';

export interface TabletSensorInput {
  level: LevelState;
  playerPos: Vec3Like;
  playerYaw: number;
  power: PowerSnapshot;
  flaresRemaining: number;
  batteryPercent: number;
  motionBlips: readonly Vec3Like[];
  elapsedTime: number;
}

/**
 * Live 12 Hz diegetic 512x512 facility blueprint canvas rendered onto the 3D Wrist Tablet ([Tab]).
 * Shows real-time room lighting, door states, player FOV cone, breaker/exit markers, motion blips,
 * and core telemetry so players can survive even in Zero-HUD Immersion Mode.
 */
export class TabletTexture {
  readonly texture: THREE.CanvasTexture;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private lastDrawTime = -1;

  constructor(size = 512) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = size;
    this.canvas.height = size;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to create 2D context for TabletTexture');
    }
    this.ctx = ctx;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
  }

  update(input: TabletSensorInput): void {
    if (this.lastDrawTime >= 0 && input.elapsedTime - this.lastDrawTime < 0.08) {
      return;
    }
    this.lastDrawTime = input.elapsedTime;

    const { ctx, canvas } = this;
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = '#041017';
    ctx.fillRect(0, 0, w, h);

    // Subtle blueprint coordinate grid
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.09)';
    ctx.lineWidth = 1;
    for (let gx = 24; gx < w; gx += 32) {
      ctx.beginPath();
      ctx.moveTo(gx, 54);
      ctx.lineTo(gx, h - 68);
      ctx.stroke();
    }
    for (let gy = 54; gy < h - 68; gy += 32) {
      ctx.beginPath();
      ctx.moveTo(16, gy);
      ctx.lineTo(w - 16, gy);
      ctx.stroke();
    }

    // Header
    ctx.fillStyle = '#0b2533';
    ctx.fillRect(0, 0, w, 46);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 20px ui-monospace, Consolas, monospace';
    ctx.fillText('TACTICAL BLUEPRINT // SUB-04', 18, 30);

    ctx.fillStyle = input.power.isBlackout ? '#ef4444' : '#4ade80';
    ctx.font = 'bold 16px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(input.power.isBlackout ? 'BLACKOUT' : 'LINK OK', w - 18, 29);
    ctx.textAlign = 'left';

    // Map world [-15..16] x [-17..5] into canvas box [26..486] x [72..418]
    const mapX = (wx: number): number => 26 + ((wx + 15) / 31) * 460;
    const mapZ = (wz: number): number => 72 + ((wz + 17) / 22) * 340;

    // 1. Rooms with live lit/unlit tint
    const lightStates = input.level.lightState.getRoomLights();
    for (const room of input.level.rooms) {
      const rx = mapX(room.minX);
      const rz = mapZ(room.minZ);
      const rw = mapX(room.maxX) - rx;
      const rh = mapZ(room.maxZ) - rz;
      const lit =
        (lightStates.find((l) => l.roomId === room.id)?.enabled ?? false) && !input.power.isBlackout;

      ctx.fillStyle = lit ? 'rgba(245, 158, 11, 0.24)' : 'rgba(15, 23, 42, 0.78)';
      ctx.fillRect(rx, rz, rw, rh);
      ctx.strokeStyle = lit ? '#fbbf24' : '#334155';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(rx, rz, rw, rh);

      ctx.fillStyle = lit ? '#fef08a' : '#64748b';
      ctx.font = 'bold 13px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(room.name.toUpperCase(), rx + rw / 2, rz + rh / 2 + 4);
      ctx.textAlign = 'left';
    }

    // 2. Doors (green open, amber peeked, red locked, cyan sealed)
    for (const door of input.level.doors) {
      const dx = mapX(door.x);
      const dz = mapZ(door.z);
      const peeked = !door.isOpen && (door.openFraction ?? 0) > 0.1;
      ctx.strokeStyle = door.isOpen
        ? '#4ade80'
        : door.locked
          ? '#ef4444'
          : peeked
            ? '#fbbf24'
            : '#38bdf8';
      ctx.lineWidth = 5;
      ctx.beginPath();
      if (door.axis === 'x') {
        ctx.moveTo(dx - 12, dz);
        ctx.lineTo(dx + 12, dz);
      } else {
        ctx.moveTo(dx, dz - 12);
        ctx.lineTo(dx, dz + 12);
      }
      ctx.stroke();
    }

    // 3. Key Facility Landmarks (Breaker, Exit, Generator)
    const objSnap = input.level.objectives.getSnapshot();
    const drawMarker = (wx: number, wz: number, color: string, label: string): void => {
      const mx = mapX(wx);
      const mz = mapZ(wz);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(mx, mz, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = 'bold 11px ui-monospace, Consolas, monospace';
      ctx.fillText(label, mx + 9, mz + 4);
    };

    drawMarker(
      input.level.objectives.breaker.x,
      input.level.objectives.breaker.z,
      objSnap.breakerRestored ? '#4ade80' : '#f59e0b',
      'BRK',
    );
    drawMarker(
      input.level.objectives.exit.x,
      input.level.objectives.exit.z,
      objSnap.exitUnlocked ? '#4ade80' : '#ef4444',
      'EXIT',
    );
    drawMarker(12.2, -6.0, '#fb923c', 'GEN');

    // 4. Acoustic / Motion Sensor Blips (pulsing radar ping rings!)
    const pingPhase = (input.elapsedTime * 1.8) % 1;
    for (const blip of input.motionBlips) {
      const bx = mapX(blip.x);
      const bz = mapZ(blip.z);
      ctx.strokeStyle = `rgba(248, 113, 113, ${(1 - pingPhase) * 0.85})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bx, bz, 6 + pingPhase * 18, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#f87171';
      ctx.beginPath();
      ctx.arc(bx, bz, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Player Position & Live Directional FOV Cone
    const px = mapX(input.playerPos.x);
    const pz = mapZ(input.playerPos.z);
    // In world coordinates: yaw = 0 faces -Z (upward on map, angle = -PI/2)
    const fwdX = -Math.sin(input.playerYaw);
    const fwdZ = -Math.cos(input.playerYaw);
    const mapAng = Math.atan2(fwdZ, fwdX);

    ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
    ctx.beginPath();
    ctx.moveTo(px, pz);
    ctx.arc(px, pz, 38, mapAng - 0.5, mapAng + 0.5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(px, pz, 5.5, 0, Math.PI * 2);
    ctx.fill();

    // 6. Diegetic Footer Telemetry (makes Zero-HUD Immersion Mode completely playable!)
    ctx.fillStyle = '#071c27';
    ctx.fillRect(0, h - 62, w, 62);
    ctx.strokeStyle = '#155e75';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, h - 62);
    ctx.lineTo(w, h - 62);
    ctx.stroke();

    ctx.font = 'bold 16px ui-monospace, Consolas, monospace';
    ctx.fillStyle = '#bae6fd';
    ctx.fillText(
      `FUEL:${input.power.fuelPercent.toFixed(0)}%   LOAD:${input.power.loadWatts}/${input.power.capacityWatts}W`,
      18,
      h - 36,
    );
    ctx.fillStyle = '#fde68a';
    ctx.fillText(
      `BATT:${input.batteryPercent.toFixed(0)}%   FUSES:${objSnap.installedFuses}/${objSnap.requiredFuses}   FLARES:${input.flaresRemaining}`,
      18,
      h - 14,
    );

    // Subtle scanlines
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    for (let y = 0; y < h; y += 4) {
      ctx.fillRect(0, y, w, 1.5);
    }

    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}
