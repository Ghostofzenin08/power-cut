import { resolveHorizontalCollision, type AABBCollider, type Vec3Like } from '../world/collision';

export interface ActiveFlare {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  radius: number;
  resting: boolean;
}

export interface PointLightZone {
  position: Vec3Like;
  radius: number;
  intensity: number;
}

/**
 * Pure deterministic simulation for throwable Emergency Chemical Flares ([G]).
 * Launches bouncing red glow flares that create temporary 12-second safe-light freeze zones,
 * giving players a thrilling emergency counterplay during blackouts or dead flashlight battery.
 */
export class FlareSystem {
  private readonly maxFlares: number;
  private remaining: number;
  private nextId = 1;
  private readonly activeFlares: ActiveFlare[] = [];

  constructor(initialFlares = 3) {
    this.maxFlares = Math.max(0, initialFlares);
    this.remaining = this.maxFlares;
  }

  reset(flares = this.maxFlares): void {
    this.remaining = Math.max(0, flares);
    this.activeFlares.length = 0;
  }

  get flaresRemaining(): number {
    return this.remaining;
  }

  getActiveFlares(): readonly ActiveFlare[] {
    return this.activeFlares;
  }

  throwFlare(origin: Vec3Like, lookDir: Vec3Like, throwSpeed = 7.2): ActiveFlare | null {
    if (this.remaining <= 0) return null;
    this.remaining -= 1;

    const len = Math.hypot(lookDir.x, lookDir.y, lookDir.z) || 1;
    const dx = lookDir.x / len;
    const dy = lookDir.y / len;
    const dz = lookDir.z / len;

    const flare: ActiveFlare = {
      id: this.nextId++,
      x: origin.x + dx * 0.35,
      y: Math.max(0.25, origin.y - 0.1),
      z: origin.z + dz * 0.35,
      vx: dx * throwSpeed,
      vy: Math.max(-1.5, dy * throwSpeed + 1.6),
      vz: dz * throwSpeed,
      life: 12.0,
      maxLife: 12.0,
      radius: 4.8,
      resting: false,
    };
    this.activeFlares.push(flare);
    return flare;
  }

  update(dt: number, colliders: readonly AABBCollider[]): void {
    const safeDt = Math.max(0, dt);

    for (let i = this.activeFlares.length - 1; i >= 0; i--) {
      const f = this.activeFlares[i];
      if (!f) continue;
      f.life -= safeDt;
      if (f.life <= 0) {
        this.activeFlares.splice(i, 1);
        continue;
      }

      if (f.resting) continue;

      f.vy -= 14.5 * safeDt;
      const nextX = f.x + f.vx * safeDt;
      const nextZ = f.z + f.vz * safeDt;
      const resolved = resolveHorizontalCollision(
        nextX,
        nextZ,
        0.14,
        Math.max(0, f.y - 0.08),
        f.y + 0.14,
        colliders,
      );

      // Reflect velocity if bounced off a wall/prop
      if (Math.abs(resolved.x - nextX) > 0.002) {
        f.vx = -f.vx * 0.45;
      }
      if (Math.abs(resolved.z - nextZ) > 0.002) {
        f.vz = -f.vz * 0.45;
      }

      f.x = resolved.x;
      f.z = resolved.z;
      f.y += f.vy * safeDt;

      if (f.y <= 0.06) {
        f.y = 0.06;
        if (Math.abs(f.vy) > 0.7) {
          f.vy = -f.vy * 0.35;
        } else {
          f.vy = 0;
        }
        f.vx *= 0.72;
        f.vz *= 0.72;
        if (Math.hypot(f.vx, f.vz) < 0.12 && f.vy === 0) {
          f.vx = 0;
          f.vz = 0;
          f.resting = true;
        }
      }
    }
  }

  /** Exports active burning flares as LightStateManager-compatible point light zones. */
  getLightZones(): PointLightZone[] {
    return this.activeFlares.map((f) => {
      const fade = f.life < 2.0 ? Math.max(0.25, f.life / 2.0) : 1.0;
      return {
        position: { x: f.x, y: f.y + 0.2, z: f.z },
        radius: f.radius,
        intensity: fade,
      };
    });
  }
}
