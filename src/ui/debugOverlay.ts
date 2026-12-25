import type { InputSnapshot } from '../core/input';
import type { RenderStats } from '../core/sceneManager';

export interface DebugMetrics {
  fps: number;
  frameMs: number;
  simTicks: number;
  renderStats: RenderStats;
  input: InputSnapshot;
  playerPos?: { x: number; y: number; z: number };
  crouching?: boolean;
  roomName?: string;
  flashlightOn?: boolean;
  flashlightBattery?: number;
  lightDebugOn?: boolean;
  stalkerState?: string;
  stalkerDist?: number;
  entitiesSummary?: string;
  tension?: number;
  postFxOn?: boolean;
}

/**
 * Lightweight DOM debug overlay (toggleable with F3).
 */
export class DebugOverlay {
  private readonly root: HTMLDivElement;
  private visible = false;

  constructor() {
    this.root = document.createElement('div');
    this.root.className = 'debug-overlay';
    this.root.style.display = 'none';
    document.body.appendChild(this.root);
  }

  toggle(): void {
    this.visible = !this.visible;
    this.root.style.display = this.visible ? 'block' : 'none';
    document.body.classList.toggle('debug-active', this.visible);
  }

  isVisible(): boolean {
    return this.visible;
  }

  update(metrics: DebugMetrics): void {
    if (!this.visible) return;
    const {
      fps,
      frameMs,
      simTicks,
      renderStats,
      input,
      playerPos,
      crouching,
      roomName,
      flashlightOn,
      flashlightBattery,
      lightDebugOn,
      stalkerState,
      stalkerDist,
      entitiesSummary,
      tension,
      postFxOn,
    } = metrics;
    const posStr = playerPos
      ? `(${playerPos.x.toFixed(2)}, ${playerPos.y.toFixed(2)}, ${playerPos.z.toFixed(2)})`
      : 'n/a';
    const battStr = flashlightBattery !== undefined ? `${flashlightBattery.toFixed(0)}%` : 'n/a';
    const stalkerDistStr = stalkerDist !== undefined ? `${stalkerDist.toFixed(1)}m` : 'n/a';
    const tensionStr = tension !== undefined ? `${(tension * 100).toFixed(0)}%` : '0%';
    this.root.textContent = [
      `POWER CUT [v3.0] (F3 debug | F4 light | F6 event | F7 PostFX | M mute)`,
      `FPS: ${fps.toFixed(0)} (${frameMs.toFixed(1)} ms) | Ticks: ${simTicks}`,
      `Draw Calls: ${renderStats.drawCalls} | Tris: ${renderStats.triangles}`,
      `Lights: ${renderStats.lightCount} (Shadow: ${renderStats.shadowLightCount}) | LightDebug: ${lightDebugOn ? 'ON' : 'OFF'} | PostFX: ${postFxOn ? 'ON' : 'OFF'}`,
      `Pos: ${posStr} | Crouch: ${crouching ? 'YES' : 'NO'} | Tension: ${tensionStr}`,
      `Room: ${roomName ?? 'Unknown'} | Flashlight: ${flashlightOn ? 'ON' : 'OFF'} (${battStr})`,
      `Stalker: ${stalkerState?.toUpperCase() ?? 'N/A'} (${stalkerDistStr}) | ${entitiesSummary ?? ''}`,
      `Pointer Lock: ${input.pointerLocked ? 'LOCKED' : 'UNLOCKED'} | Gamepad: ${input.gamepadConnected ? 'YES' : 'NO'}`,
    ].join('\n');
  }

  dispose(): void {
    this.root.remove();
  }
}
