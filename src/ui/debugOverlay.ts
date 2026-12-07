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
}

/**
 * Lightweight DOM debug overlay (toggleable with F3).
 */
export class DebugOverlay {
  private readonly root: HTMLDivElement;
  private visible = true;

  constructor() {
    this.root = document.createElement('div');
    this.root.className = 'debug-overlay';
    document.body.appendChild(this.root);
  }

  toggle(): void {
    this.visible = !this.visible;
    this.root.style.display = this.visible ? 'block' : 'none';
  }

  isVisible(): boolean {
    return this.visible;
  }

  update(metrics: DebugMetrics): void {
    if (!this.visible) return;
    const { fps, frameMs, simTicks, renderStats, input, playerPos, crouching, roomName } = metrics;
    const posStr = playerPos
      ? `(${playerPos.x.toFixed(2)}, ${playerPos.y.toFixed(2)}, ${playerPos.z.toFixed(2)})`
      : 'n/a';
    this.root.textContent = [
      `POWER CUT [Phase 1] (F3 toggle)`,
      `FPS: ${fps.toFixed(0)} (${frameMs.toFixed(1)} ms) | Ticks: ${simTicks}`,
      `Draw Calls: ${renderStats.drawCalls} | Tris: ${renderStats.triangles}`,
      `Lights: ${renderStats.lightCount} (Shadow: ${renderStats.shadowLightCount})`,
      `Pos: ${posStr} | Crouch: ${crouching ? 'YES' : 'NO'}`,
      `Room: ${roomName ?? 'Unknown'}`,
      `Pointer Lock: ${input.pointerLocked ? 'LOCKED' : 'UNLOCKED'} | Gamepad: ${input.gamepadConnected ? 'YES' : 'NO'}`,
    ].join('\n');
  }

  dispose(): void {
    this.root.remove();
  }
}
