import * as THREE from 'three';
import type { PowerSnapshot } from '../power/powerGrid';

export interface LiveCrtRoomStatus {
  code: string;
  lit: boolean;
}

/**
 * Live diegetic 3D CRT monitor canvas rendered directly onto the Security Office terminal.
 * Throttled to ~10 Hz so it adds negligible CPU/GPU upload cost while making the desk feel alive.
 */
export class LiveCrtTexture {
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
      throw new Error('Failed to create 2D context for LiveCrtTexture');
    }
    this.ctx = ctx;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.drawOffline();
  }

  update(
    elapsedTime: number,
    powered: boolean,
    power: PowerSnapshot,
    rooms: readonly LiveCrtRoomStatus[],
  ): void {
    if (this.lastDrawTime >= 0 && elapsedTime - this.lastDrawTime < 0.1) {
      return;
    }
    this.lastDrawTime = elapsedTime;

    if (!powered || power.isBlackout) {
      this.drawOffline(power.isBlackout);
      return;
    }

    const { ctx, canvas } = this;
    const w = canvas.width;
    const h = canvas.height;

    const isAlert = power.activeEvent !== 'none';
    const primary = isAlert ? '#f59e0b' : '#22d3ee';
    const dim = isAlert ? '#78350f' : '#0e4f63';

    ctx.fillStyle = '#031017';
    ctx.fillRect(0, 0, w, h);

    // Outer frame
    ctx.strokeStyle = primary;
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 14, w - 28, h - 28);

    // Header bar
    ctx.fillStyle = dim;
    ctx.fillRect(20, 20, w - 40, 46);
    ctx.fillStyle = '#e0f2fe';
    ctx.font = 'bold 24px ui-monospace, Consolas, monospace';
    ctx.fillText('POWER GRID OS // v2.0', 34, 51);

    // Blinking online dot
    ctx.fillStyle = Math.floor(elapsedTime * 2) % 2 === 0 ? '#4ade80' : '#166534';
    ctx.beginPath();
    ctx.arc(w - 46, 43, 9, 0, Math.PI * 2);
    ctx.fill();

    // Load & fuel telemetry
    ctx.fillStyle = '#bae6fd';
    ctx.font = 'bold 22px ui-monospace, Consolas, monospace';
    ctx.fillText(`LOAD: ${power.loadWatts} / ${power.capacityWatts} W`, 34, 108);
    ctx.fillText(`FUEL: ${power.fuelPercent.toFixed(0)}%`, 34, 142);

    // Load bar
    ctx.fillStyle = '#0c2330';
    ctx.fillRect(34, 158, w - 68, 22);
    ctx.fillStyle = power.loadPercent > 85 ? '#f97316' : '#38bdf8';
    ctx.fillRect(34, 158, ((w - 68) * Math.min(100, power.loadPercent)) / 100, 22);

    // Live animated AC power waveform oscilloscope
    ctx.strokeStyle = '#0e3a4c';
    ctx.lineWidth = 2;
    ctx.strokeRect(34, 200, w - 68, 126);

    ctx.strokeStyle = primary;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    const amp = 18 + (power.loadPercent / 100) * 28 + (power.activeEvent === 'surge' ? 14 : 0);
    const freq = power.activeEvent === 'surge' ? 0.08 : 0.045;
    for (let x = 0; x <= w - 76; x += 6) {
      const px = 38 + x;
      const wave =
        Math.sin(x * freq + elapsedTime * 7.5) * amp +
        Math.sin(x * freq * 2.7 - elapsedTime * 11) * (amp * 0.28);
      const py = 263 + wave;
      if (x === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Sector lighting status tiles
    ctx.font = 'bold 17px ui-monospace, Consolas, monospace';
    ctx.fillStyle = '#7dd3fc';
    ctx.fillText('SECTOR LIGHTING MATRIX:', 34, 362);

    const tileW = 82;
    rooms.slice(0, 5).forEach((room, i) => {
      const tx = 34 + i * (tileW + 8);
      const ty = 378;
      ctx.fillStyle = room.lit ? 'rgba(245, 158, 11, 0.28)' : 'rgba(15, 23, 42, 0.9)';
      ctx.fillRect(tx, ty, tileW, 44);
      ctx.strokeStyle = room.lit ? '#fbbf24' : '#334155';
      ctx.lineWidth = 2;
      ctx.strokeRect(tx, ty, tileW, 44);

      ctx.fillStyle = room.lit ? '#fde68a' : '#64748b';
      ctx.fillText(room.code, tx + 14, ty + 28);
    });

    // Event warning footer
    if (isAlert) {
      ctx.fillStyle = 'rgba(220, 38, 38, 0.85)';
      ctx.fillRect(34, 440, w - 68, 42);
      ctx.fillStyle = '#fef2f2';
      ctx.font = 'bold 21px ui-monospace, Consolas, monospace';
      const msg =
        power.activeEvent === 'brownout'
          ? `WARNING: BROWNOUT (${power.eventTimeRemaining.toFixed(0)}s)`
          : `ALERT: POWER SURGE (${power.eventTimeRemaining.toFixed(0)}s)`;
      ctx.fillText(msg, 52, 468);
    } else {
      ctx.fillStyle = '#38bdf8';
      ctx.font = '18px ui-monospace, Consolas, monospace';
      ctx.fillText('[E] OPEN 4-CAM CCTV   |   [Q] STANDBY', 42, 468);
    }

    // Subtle CRT scanlines
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    for (let y = 0; y < h; y += 4) {
      ctx.fillRect(0, y, w, 2);
    }

    this.texture.needsUpdate = true;
  }

  private drawOffline(isBlackout = false): void {
    const { ctx, canvas } = this;
    ctx.fillStyle = '#05080d';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = isBlackout ? '#7f1d1d' : '#1e293b';
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36);

    ctx.fillStyle = isBlackout ? '#ef4444' : '#475569';
    ctx.font = 'bold 34px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(isBlackout ? 'GRID BLACKOUT' : 'TERMINAL STANDBY', canvas.width / 2, 240);

    ctx.font = '20px ui-monospace, Consolas, monospace';
    ctx.fillStyle = '#64748b';
    ctx.fillText(
      isBlackout ? 'REFUEL EMERGENCY GENERATOR' : 'PRESS [E] TO POWER ON (280W)',
      canvas.width / 2,
      290,
    );
    ctx.textAlign = 'left';
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}
