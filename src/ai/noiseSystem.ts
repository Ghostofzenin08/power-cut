import type { Vec3Like } from '../world/collision';

export type NoiseKind = 'sprint' | 'door' | 'generator' | 'flare' | 'breaker' | 'voice';

export interface NoiseEvent {
  x: number;
  y: number;
  z: number;
  radius: number;
  intensity: number;
  ttl: number;
  kind: NoiseKind;
}

/**
 * Pure deterministic acoustic propagation tracker.
 * Sprinting, slamming doors, tossing flares, and working machinery emit timed noise spheres
 * that attract Stalkers and Lurkers to investigate the sound origin.
 */
export class NoiseSystem {
  private readonly events: NoiseEvent[] = [];

  emit(pos: Vec3Like, radius: number, kind: NoiseKind, intensity = 1.0, ttl = 4.5): void {
    this.events.push({
      x: pos.x,
      y: pos.y,
      z: pos.z,
      radius: Math.max(0.5, radius),
      intensity: Math.max(0.1, intensity),
      ttl: Math.max(0.2, ttl),
      kind,
    });
    // Cap active queue cleanly
    if (this.events.length > 24) {
      this.events.shift();
    }
  }

  update(dt: number): void {
    const safeDt = Math.max(0, dt);
    for (let i = this.events.length - 1; i >= 0; i--) {
      const ev = this.events[i];
      if (!ev) continue;
      ev.ttl -= safeDt;
      if (ev.ttl <= 0) {
        this.events.splice(i, 1);
      }
    }
  }

  clear(): void {
    this.events.length = 0;
  }

  getActiveEvents(): readonly NoiseEvent[] {
    return this.events;
  }

  /**
   * Returns the strongest active noise event audible from `listenerPos`, or null if silent.
   */
  queryLoudestHeard(listenerPos: Vec3Like): NoiseEvent | null {
    let best: NoiseEvent | null = null;
    let bestScore = 0;

    for (const ev of this.events) {
      const dist = Math.hypot(ev.x - listenerPos.x, ev.z - listenerPos.z);
      if (dist > ev.radius) continue;
      const score = ev.intensity * (1 - dist / ev.radius);
      if (score > bestScore) {
        bestScore = score;
        best = ev;
      }
    }
    return best;
  }
}
