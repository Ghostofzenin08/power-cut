import type { ShiftGrade } from './shiftStats';

export const CURRENT_SAVE_VERSION = 1;
const SAVE_STORAGE_KEY = 'power-cut-save-v1';

export interface SaveDataV1 {
  version: 1;
  currentNight: number;
  highestNightUnlocked: number;
  nightsCompleted: number[];
  bestGrades: Record<number, ShiftGrade>;
  seed: string;
  updatedAtIso: string;
}

export function createDefaultSave(seed = 'power-cut-shift'): SaveDataV1 {
  return {
    version: CURRENT_SAVE_VERSION,
    currentNight: 1,
    highestNightUnlocked: 1,
    nightsCompleted: [],
    bestGrades: {},
    seed,
    updatedAtIso: new Date().toISOString(),
  };
}

function clampNight(n: number): number {
  if (!Number.isFinite(n)) return 1;
  return Math.max(1, Math.min(4, Math.floor(n)));
}

/**
 * Parses and migrates raw JSON save data safely without throwing.
 */
export function parseAndMigrateSave(rawJson: string | null): SaveDataV1 | null {
  if (!rawJson) return null;
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    if (typeof parsed !== 'object') return null;

    const currentNight = clampNight(
      typeof parsed['currentNight'] === 'number' ? parsed['currentNight'] : 1,
    );
    const highestNightUnlocked = clampNight(
      typeof parsed['highestNightUnlocked'] === 'number'
        ? parsed['highestNightUnlocked']
        : currentNight,
    );
    const nightsCompleted = Array.isArray(parsed['nightsCompleted'])
      ? parsed['nightsCompleted']
          .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
          .map(clampNight)
      : [];
    const seed =
      typeof parsed['seed'] === 'string' && parsed['seed'].length > 0
        ? parsed['seed']
        : 'power-cut-shift';
    const updatedAtIso =
      typeof parsed['updatedAtIso'] === 'string'
        ? parsed['updatedAtIso']
        : new Date().toISOString();

    const rawGrades =
      typeof parsed['bestGrades'] === 'object' && parsed['bestGrades'] !== null
        ? (parsed['bestGrades'] as Record<string, unknown>)
        : {};
    const bestGrades: Record<number, ShiftGrade> = {};
    for (const [k, v] of Object.entries(rawGrades)) {
      const n = Number(k);
      if (n >= 1 && n <= 4 && (v === 'S' || v === 'A' || v === 'B' || v === 'C')) {
        bestGrades[n] = v;
      }
    }

    return {
      version: CURRENT_SAVE_VERSION,
      currentNight,
      highestNightUnlocked: Math.max(currentNight, highestNightUnlocked),
      nightsCompleted: Array.from(new Set(nightsCompleted)).sort((a, b) => a - b),
      bestGrades,
      seed,
      updatedAtIso,
    };
  } catch {
    return null;
  }
}

export function loadSave(): SaveDataV1 | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    return parseAndMigrateSave(localStorage.getItem(SAVE_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function writeSave(save: SaveDataV1): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota errors
  }
}

const GRADE_RANK: Record<ShiftGrade, number> = { S: 4, A: 3, B: 2, C: 1 };

export function recordNightCheckpoint(
  existing: SaveDataV1 | null,
  completedNight: number,
  seed = 'power-cut-shift',
  grade?: ShiftGrade,
): SaveDataV1 {
  const base = existing ?? createDefaultSave(seed);
  const completed = Array.from(new Set([...base.nightsCompleted, clampNight(completedNight)])).sort(
    (a, b) => a - b,
  );
  const nextNight = clampNight(completedNight + 1);
  const bestGrades = { ...base.bestGrades };
  if (grade) {
    const prev = bestGrades[completedNight];
    if (!prev || GRADE_RANK[grade] > GRADE_RANK[prev]) {
      bestGrades[completedNight] = grade;
    }
  }
  return {
    version: CURRENT_SAVE_VERSION,
    currentNight: nextNight,
    highestNightUnlocked: Math.max(base.highestNightUnlocked, nextNight),
    nightsCompleted: completed,
    bestGrades,
    seed: base.seed,
    updatedAtIso: new Date().toISOString(),
  };
}

export function clearSave(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(SAVE_STORAGE_KEY);
  } catch {
    // Ignore
  }
}
