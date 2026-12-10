export type ShiftGrade = 'S' | 'A' | 'B' | 'C';

export interface ShiftMetrics {
  elapsedSeconds: number;
  fuelRemainingPercent: number;
  blackoutsCount: number;
  freezesTriggered: number;
}

export interface ShiftEvaluation {
  grade: ShiftGrade;
  score: number;
  summary: string;
}

/**
 * Computes deterministic S/A/B/C shift evaluation from night completion metrics.
 */
export function evaluateShift(metrics: ShiftMetrics): ShiftEvaluation {
  let score = 100;

  // Time penalty after 2 minutes
  if (metrics.elapsedSeconds > 120) {
    score -= Math.min(35, Math.floor((metrics.elapsedSeconds - 120) / 10));
  }
  // Fuel bonus/penalty
  if (metrics.fuelRemainingPercent >= 50) {
    score += 10;
  } else if (metrics.fuelRemainingPercent < 20) {
    score -= 12;
  }
  // Blackout penalty
  score -= metrics.blackoutsCount * 20;
  // Tactical freeze bonus (up to +15)
  score += Math.min(15, metrics.freezesTriggered * 3);

  const grade: ShiftGrade = score >= 105 ? 'S' : score >= 85 ? 'A' : score >= 65 ? 'B' : 'C';

  const mins = Math.floor(metrics.elapsedSeconds / 60);
  const secs = Math.floor(metrics.elapsedSeconds % 60);
  const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  return {
    grade,
    score,
    summary: `RANK ${grade} • Time ${timeStr} • Fuel ${metrics.fuelRemainingPercent.toFixed(0)}% • Freezes ${metrics.freezesTriggered} • Blackouts ${metrics.blackoutsCount}`,
  };
}
