import type { AABBCollider } from './collision';

export interface NavGridConfig {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  cellSize: number;
  agentRadius?: number;
}

export interface GridCoord {
  gx: number;
  gz: number;
}

/**
 * 2D uniform navigation grid for AI pathfinding.
 * Built deterministically from level AABB colliders.
 */
export class NavGrid {
  readonly minX: number;
  readonly minZ: number;
  readonly cellSize: number;
  readonly cols: number;
  readonly rows: number;
  private readonly walkable: Uint8Array;

  constructor(config: NavGridConfig) {
    this.minX = config.minX;
    this.minZ = config.minZ;
    this.cellSize = config.cellSize;
    this.cols = Math.max(1, Math.ceil((config.maxX - config.minX) / config.cellSize));
    this.rows = Math.max(1, Math.ceil((config.maxZ - config.minZ) / config.cellSize));
    this.walkable = new Uint8Array(this.cols * this.rows);
    this.walkable.fill(1);
  }

  /** Recomputes walkability from active colliders within agent vertical clearance. */
  bakeFromColliders(
    colliders: readonly AABBCollider[],
    agentRadius = 0.3,
    agentMinY = 0.05,
    agentMaxY = 1.7,
  ): void {
    this.walkable.fill(1);

    for (let gz = 0; gz < this.rows; gz++) {
      for (let gx = 0; gx < this.cols; gx++) {
        const { x, z } = this.gridToWorld(gx, gz);
        let blocked = false;

        for (const box of colliders) {
          if (!box.active) continue;
          if (agentMaxY <= box.minY + 0.001 || agentMinY >= box.maxY - 0.001) {
            continue;
          }
          const closestX = Math.max(box.minX, Math.min(x, box.maxX));
          const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
          const dx = x - closestX;
          const dz = z - closestZ;
          if (dx * dx + dz * dz < agentRadius * agentRadius) {
            blocked = true;
            break;
          }
        }

        if (blocked) {
          this.walkable[gz * this.cols + gx] = 0;
        }
      }
    }
  }

  inBounds(gx: number, gz: number): boolean {
    return gx >= 0 && gx < this.cols && gz >= 0 && gz < this.rows;
  }

  isWalkable(gx: number, gz: number): boolean {
    if (!this.inBounds(gx, gz)) return false;
    return this.walkable[gz * this.cols + gx] === 1;
  }

  worldToGrid(x: number, z: number): GridCoord {
    const gx = Math.floor((x - this.minX) / this.cellSize);
    const gz = Math.floor((z - this.minZ) / this.cellSize);
    return {
      gx: Math.max(0, Math.min(this.cols - 1, gx)),
      gz: Math.max(0, Math.min(this.rows - 1, gz)),
    };
  }

  gridToWorld(gx: number, gz: number): { x: number; z: number } {
    return {
      x: this.minX + (gx + 0.5) * this.cellSize,
      z: this.minZ + (gz + 0.5) * this.cellSize,
    };
  }

  /** Returns 4-way (or 8-way with corner-cutting prevention) walkable neighbors. */
  getNeighbors(gx: number, gz: number, allowDiagonals = true): GridCoord[] {
    const neighbors: GridCoord[] = [];
    const cardinal: readonly [number, number][] = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];

    for (const [dx, dz] of cardinal) {
      const nx = gx + dx;
      const nz = gz + dz;
      if (this.isWalkable(nx, nz)) {
        neighbors.push({ gx: nx, gz: nz });
      }
    }

    if (allowDiagonals) {
      const diagonals: readonly [number, number][] = [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ];
      for (const [dx, dz] of diagonals) {
        const nx = gx + dx;
        const nz = gz + dz;
        if (
          this.isWalkable(nx, nz) &&
          this.isWalkable(gx + dx, gz) &&
          this.isWalkable(gx, gz + dz)
        ) {
          neighbors.push({ gx: nx, gz: nz });
        }
      }
    }

    return neighbors;
  }
}
