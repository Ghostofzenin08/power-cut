export interface ParsedShiftQuery {
  night: number | null;
  seed: string | null;
}

export interface IncidentReportData {
  outcome: 'SURVIVED' | 'TERMINATED';
  nightNumber: number;
  seed: string;
  grade: string;
  elapsedSeconds: number;
  fuelRemainingPercent: number;
  freezesTriggered: number;
  blackoutsCount: number;
  causeOfDeath?: string;
}

/**
 * Parses shareable deep-link query params (`?night=3&seed=BLACKOUT99`) cleanly.
 */
export function parseShiftUrlParams(search: string): ParsedShiftQuery {
  if (!search) return { night: null, seed: null };
  const params = new URLSearchParams(search);
  const rawNight = params.get('night');
  const parsedNight = rawNight ? Number.parseInt(rawNight, 10) : NaN;
  const night =
    Number.isFinite(parsedNight) && parsedNight >= 1 && parsedNight <= 4 ? parsedNight : null;

  const rawSeed = params.get('seed')?.trim() ?? '';
  const seed = rawSeed.length > 0 ? rawSeed.slice(0, 48) : null;
  return { night, seed };
}

/**
 * Generates and downloads a shareable 960x540 stylized "SUB-LEVEL 04 INCIDENT REPORT" PNG card
 * summarizing shift rank, seed, time, fuel, freezes, and survival outcome.
 */
export function downloadIncidentReportCard(report: IncidentReportData): void {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const isWin = report.outcome === 'SURVIVED';
  const accent = isWin ? '#4ade80' : '#ef4444';

  // Dark industrial slate background
  const grad = ctx.createLinearGradient(0, 0, 960, 540);
  grad.addColorStop(0, '#050911');
  grad.addColorStop(1, '#0d1522');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 960, 540);

  // Subtle schematic grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.07)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 960; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 540);
    ctx.stroke();
  }
  for (let y = 0; y < 540; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(960, y);
    ctx.stroke();
  }

  // Outer dossier frame & top bar
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, 912, 492);
  ctx.fillStyle = accent;
  ctx.fillRect(24, 24, 912, 10);

  // Eyebrow & title
  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 18px ui-monospace, Consolas, monospace';
  ctx.fillText('FACILITY SUB-LEVEL 04  //  OFFICIAL SHIFT INCIDENT REPORT', 54, 78);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 54px ui-monospace, Consolas, monospace';
  ctx.fillText('POWER CUT', 54, 144);

  // Big Grade / Outcome Stamp on top-right
  ctx.strokeStyle = accent;
  ctx.lineWidth = 5;
  ctx.strokeRect(720, 58, 184, 128);
  ctx.fillStyle = accent;
  ctx.textAlign = 'center';
  ctx.font = 'bold 18px ui-monospace, Consolas, monospace';
  ctx.fillText(isWin ? 'SHIFT GRADE' : 'STATUS', 812, 92);
  ctx.font = 'bold 64px ui-monospace, Consolas, monospace';
  ctx.fillText(isWin ? report.grade : 'KIA', 812, 162);
  ctx.textAlign = 'left';

  // Outcome headline
  ctx.fillStyle = accent;
  ctx.font = 'bold 28px ui-monospace, Consolas, monospace';
  const headline = isWin
    ? `NIGHT ${report.nightNumber} SURVIVED — GRID RESTORED`
    : `NIGHT ${report.nightNumber} TERMINATED — ${(report.causeOfDeath ?? 'DARKNESS').toUpperCase()}`;
  ctx.fillText(headline, 54, 214);

  // Telemetry stats grid
  const mins = Math.floor(report.elapsedSeconds / 60)
    .toString()
    .padStart(2, '0');
  const secs = Math.floor(report.elapsedSeconds % 60)
    .toString()
    .padStart(2, '0');

  const stats: readonly [string, string][] = [
    ['SHAREABLE SEED', report.seed],
    ['SHIFT DURATION', `${mins}:${secs}`],
    ['FUEL REMAINING', `${report.fuelRemainingPercent.toFixed(0)}%`],
    ['ENTITIES FROZEN', String(report.freezesTriggered)],
    ['GRID BLACKOUTS', String(report.blackoutsCount)],
    ['DIFFICULTY', `NIGHT ${report.nightNumber} / 4`],
  ];

  stats.forEach(([label, val], i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const sx = 54 + col * 290;
    const sy = 262 + row * 94;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(sx, sy, 268, 76);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(sx, sy, 268, 76);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 13px ui-monospace, Consolas, monospace';
    ctx.fillText(label, sx + 14, sy + 26);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 24px ui-monospace, Consolas, monospace';
    ctx.fillText(val.slice(0, 16), sx + 14, sy + 58);
  });

  // Footer
  ctx.fillStyle = '#64748b';
  ctx.font = '15px ui-monospace, Consolas, monospace';
  ctx.fillText(
    `Challenge Link Param: ?night=${report.nightNumber}&seed=${encodeURIComponent(report.seed)}`,
    54,
    488,
  );

  const link = document.createElement('a');
  link.download = `power-cut-night${report.nightNumber}-${report.seed.replace(/[^a-z0-9_-]/gi, '_')}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
