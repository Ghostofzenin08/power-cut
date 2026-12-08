import type { LightStateManager } from '../lighting/lightStateManager';
import type { Vec3Like } from '../world/collision';
import type { GridCoord, NavGrid } from '../world/navGrid';

export interface PathfindingOptions {
  /** Optional light state to penalize lit cells so entities prefer dark routes. */
  lightState?: LightStateManager;
  /** Extra traversal cost added to lit cells (default 12). */
  litCellPenalty?: number;
  /** Maximum A* node expansions before aborting (default 1500). */
  maxIterations?: number;
}

interface AStarNode {
  gx: number;
  gz: number;
  g: number;
  f: number;
}

function coordKey(gx: number, gz: number, cols: number): number {
  return gz * cols + gx;
}

function findNearestWalkable(navGrid: NavGrid, origin: GridCoord): GridCoord | null {
  if (navGrid.isWalkable(origin.gx, origin.gz)) return origin;

  for (let radius = 1; radius <= 3; radius++) {
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const nx = origin.gx + dx;
        const nz = origin.gz + dz;
        if (navGrid.isWalkable(nx, nz)) {
          return { gx: nx, gz: nz };
        }
      }
    }
  }
  return null;
}

/**
 * Deterministic A* pathfinder over NavGrid.
 * Optionally penalizes lit cells so entities route through darkness when possible.
 */
export function findPath(
  navGrid: NavGrid,
  startWorld: { x: number; z: number },
  goalWorld: { x: number; z: number },
  options: PathfindingOptions = {},
): Vec3Like[] {
  const startRaw = navGrid.worldToGrid(startWorld.x, startWorld.z);
  const goalRaw = navGrid.worldToGrid(goalWorld.x, goalWorld.z);

  const start = findNearestWalkable(navGrid, startRaw);
  const goal = findNearestWalkable(navGrid, goalRaw);
  if (!start || !goal) return [];

  if (start.gx === goal.gx && start.gz === goal.gz) {
    const p = navGrid.gridToWorld(goal.gx, goal.gz);
    return [{ x: p.x, y: 0, z: p.z }];
  }

  const cols = navGrid.cols;
  const maxIterations = options.maxIterations ?? 1500;
  const litPenalty = options.litCellPenalty ?? 12;

  const open: AStarNode[] = [
    {
      gx: start.gx,
      gz: start.gz,
      g: 0,
      f: Math.hypot(goal.gx - start.gx, goal.gz - start.gz),
    },
  ];
  const gScore = new Map<number, number>();
  const cameFrom = new Map<number, number>();
  const closed = new Set<number>();

  const startKey = coordKey(start.gx, start.gz, cols);
  gScore.set(startKey, 0);

  let iterations = 0;
  while (open.length > 0 && iterations < maxIterations) {
    iterations += 1;

    // Pop lowest-f node deterministically
    let bestIdx = 0;
    let bestNode = open[0];
    for (let i = 1; i < open.length; i++) {
      const candidate = open[i];
      if (candidate && bestNode && candidate.f < bestNode.f) {
        bestIdx = i;
        bestNode = candidate;
      }
    }
    if (!bestNode) break;
    open.splice(bestIdx, 1);

    const currentKey = coordKey(bestNode.gx, bestNode.gz, cols);
    if (bestNode.gx === goal.gx && bestNode.gz === goal.gz) {
      return reconstructPath(navGrid, cameFrom, currentKey, cols);
    }

    closed.add(currentKey);

    const neighbors = navGrid.getNeighbors(bestNode.gx, bestNode.gz, true);
    for (const next of neighbors) {
      const nextKey = coordKey(next.gx, next.gz, cols);
      if (closed.has(nextKey)) continue;

      const isDiag = next.gx !== bestNode.gx && next.gz !== bestNode.gz;
      let stepCost = isDiag ? Math.SQRT2 : 1;

      if (options.lightState) {
        const w = navGrid.gridToWorld(next.gx, next.gz);
        if (options.lightState.queryPoint({ x: w.x, y: 0.9, z: w.z }).lit) {
          stepCost += litPenalty;
        }
      }

      const tentativeG = bestNode.g + stepCost;
      const existingG = gScore.get(nextKey);
      if (existingG !== undefined && tentativeG >= existingG) {
        continue;
      }

      cameFrom.set(nextKey, currentKey);
      gScore.set(nextKey, tentativeG);
      const h = Math.hypot(goal.gx - next.gx, goal.gz - next.gz);

      const existingIdx = open.findIndex((n) => n.gx === next.gx && n.gz === next.gz);
      if (existingIdx >= 0) {
        const node = open[existingIdx];
        if (node) {
          node.g = tentativeG;
          node.f = tentativeG + h;
        }
      } else {
        open.push({ gx: next.gx, gz: next.gz, g: tentativeG, f: tentativeG + h });
      }
    }
  }

  return [];
}

function reconstructPath(
  navGrid: NavGrid,
  cameFrom: Map<number, number>,
  endKey: number,
  cols: number,
): Vec3Like[] {
  const path: Vec3Like[] = [];
  let current: number | undefined = endKey;
  while (current !== undefined) {
    const gx = current % cols;
    const gz = Math.floor(current / cols);
    const w = navGrid.gridToWorld(gx, gz);
    path.push({ x: w.x, y: 0, z: w.z });
    current = cameFrom.get(current);
  }
  path.reverse();
  // Drop the starting cell so entity immediately moves toward next waypoint
  if (path.length > 1) {
    path.shift();
  }
  return path;
}
