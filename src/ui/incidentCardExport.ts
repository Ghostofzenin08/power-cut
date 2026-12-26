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
  /** Live captured bodycam frame (JPEG/PNG data URL) taken right before death or extraction. */
  snapshotDataUrl?: string | null;
  /** Peak microphone dB recorded when Mic Mode was active. */
  peakMicDb?: number | null;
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

export function buildChallengeShareUrl(nightNumber: number, seed: string): string {
  if (typeof window === 'undefined') {
    return `?night=${nightNumber}&seed=${encodeURIComponent(seed)}`;
  }
  const url = new URL(window.location.href);
  url.search = `?night=${nightNumber}&seed=${encodeURIComponent(seed)}`;
  return url.toString();
}

function drawEvidenceCard(
  ctx: CanvasRenderingContext2D,
  report: IncidentReportData,
  photo: HTMLImageElement | null,
): void {
  const isWin = report.outcome === 'SURVIVED';
  const stampColor = isWin ? '#1d6b43' : '#a61c14';

  // Weathered archival evidence folder background (no generic dark-slate dashboard cards)
  ctx.fillStyle = '#151310';
  ctx.fillRect(0, 0, 960, 540);

  // Paper fiber grain across backdrop
  for (let i = 0; i < 1600; i++) {
    const gx = (i * 197) % 960;
    const gy = (i * 353) % 540;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(235, 224, 200, 0.03)' : 'rgba(0, 0, 0, 0.14)';
    ctx.fillRect(gx, gy, 2, 2);
  }

  // Left: Tilted Physical Bodycam Evidence Polaroid
  ctx.save();
  ctx.translate(310, 278);
  ctx.rotate(-0.028);

  // Polaroid drop shadow & aged cream paper stock
  ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
  ctx.fillRect(-254, -206, 516, 424);
  ctx.fillStyle = '#e7dfd0';
  ctx.fillRect(-260, -214, 516, 424);

  // Photo inner frame
  ctx.fillStyle = '#07080a';
  ctx.fillRect(-240, -194, 476, 304);
  if (photo) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(-240, -194, 476, 304);
    ctx.clip();
    const scale = Math.max(476 / Math.max(1, photo.width), 304 / Math.max(1, photo.height));
    const dw = photo.width * scale;
    const dh = photo.height * scale;
    ctx.drawImage(photo, -240 + (476 - dw) / 2, -194 + (304 - dh) / 2, dw, dh);
    // Subtle dark vignette over captured frame
    const vig = ctx.createRadialGradient(-2, -42, 80, -2, -42, 270);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.48)');
    ctx.fillStyle = vig;
    ctx.fillRect(-240, -194, 476, 304);
    ctx.restore();
  } else {
    ctx.fillStyle = '#2b2a28';
    ctx.font = 'bold 20px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('CAM FEED CORRUPTED // NO FRAME', -2, -38);
    ctx.textAlign = 'left';
  }

  // Bodycam timestamp burned onto photo corner
  const mins = String(Math.floor(report.elapsedSeconds / 60)).padStart(2, '0');
  const secs = String(Math.floor(report.elapsedSeconds % 60)).padStart(2, '0');
  ctx.fillStyle = 'rgba(244, 236, 220, 0.88)';
  ctx.font = 'bold 13px ui-monospace, Consolas, monospace';
  ctx.fillText(`AX-04  REC  02:${mins}:${secs}`, -226, -168);

  // Handwritten-style ink caption on bottom Polaroid margin
  ctx.fillStyle = '#1d1b18';
  ctx.font = 'bold 21px ui-monospace, Consolas, monospace';
  ctx.fillText(
    isWin
      ? `SHIFT 0${report.nightNumber} EXTRACTED`
      : `LAST FRAME // ${(report.causeOfDeath ?? 'DARKNESS').toUpperCase()}`,
    -236,
    148,
  );
  ctx.fillStyle = '#534c42';
  ctx.font = '14px ui-monospace, Consolas, monospace';
  ctx.fillText(
    `SEED: ${report.seed.slice(0, 22)}   ·   FUEL ${report.fuelRemainingPercent.toFixed(0)}%`,
    -236,
    176,
  );

  // Translucent masking tape across top of Polaroid
  ctx.fillStyle = 'rgba(216, 198, 152, 0.56)';
  ctx.fillRect(-52, -230, 108, 28);
  ctx.restore();

  // Right: Typewritten Archival Evidence Slip
  ctx.fillStyle = '#1f1c18';
  ctx.fillRect(606, 42, 314, 456);
  ctx.strokeStyle = 'rgba(235, 224, 200, 0.2)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(606, 42, 314, 456);

  ctx.fillStyle = '#e5a63c';
  ctx.font = 'bold 12px ui-monospace, Consolas, monospace';
  ctx.fillText('EVIDENCE RECOVERY // SUB-LEVEL 04', 628, 74);

  ctx.fillStyle = '#ebe4d6';
  ctx.font = 'bold 34px ui-monospace, Consolas, monospace';
  ctx.fillText('POWER CUT', 628, 118);

  ctx.strokeStyle = 'rgba(235, 224, 200, 0.22)';
  ctx.beginPath();
  ctx.moveTo(628, 134);
  ctx.lineTo(898, 134);
  ctx.stroke();

  const rows: [string, string][] = [
    ['SHIFT', `NIGHT 0${report.nightNumber} / 04`],
    ['DURATION', `${mins}:${secs}`],
    ['FUEL LEFT', `${report.fuelRemainingPercent.toFixed(0)}%`],
    ['FREEZES', String(report.freezesTriggered)],
    ['BLACKOUTS', String(report.blackoutsCount)],
    [
      'MIC PEAK',
      report.peakMicDb && report.peakMicDb > 35 ? `${Math.round(report.peakMicDb)} dB` : 'MIC OFF',
    ],
  ];

  rows.forEach(([label, val], idx) => {
    const ry = 170 + idx * 34;
    ctx.fillStyle = 'rgba(235, 224, 200, 0.52)';
    ctx.font = '12px ui-monospace, Consolas, monospace';
    ctx.fillText(label, 628, ry);
    ctx.fillStyle = '#ebe4d6';
    ctx.font = 'bold 15px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(val, 896, ry);
    ctx.textAlign = 'left';
  });

  // Angled Rubber Stamp Seal (SIGNAL LOST / SURVIVED)
  ctx.save();
  ctx.translate(762, 412);
  ctx.rotate(-0.11);
  ctx.strokeStyle = stampColor;
  ctx.lineWidth = 4;
  ctx.strokeRect(-114, -34, 228, 68);
  ctx.strokeRect(-108, -28, 216, 56);
  ctx.fillStyle = stampColor;
  ctx.textAlign = 'center';
  ctx.font = 'bold 28px ui-monospace, Consolas, monospace';
  ctx.fillText(isWin ? `RANK ${report.grade}` : 'SIGNAL LOST', 0, 10);
  ctx.restore();

  // Footer deep-link seed
  ctx.fillStyle = 'rgba(235, 224, 200, 0.44)';
  ctx.font = '11px ui-monospace, Consolas, monospace';
  ctx.fillText(`?night=${report.nightNumber}&seed=${report.seed.slice(0, 26)}`, 628, 482);
}

/**
 * Generates and downloads a weathered 960x540 Bodycam Evidence Polaroid PNG
 * embedding the actual live last-frame screenshot taken right before death or escape.
 */
export function downloadIncidentReportCard(report: IncidentReportData): void {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const triggerDownload = (): void => {
    const link = document.createElement('a');
    link.download = `power-cut-evidence-n${report.nightNumber}-${report.seed.replace(/[^a-z0-9_-]/gi, '_')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  if (report.snapshotDataUrl) {
    const img = new Image();
    img.onload = () => {
      drawEvidenceCard(ctx, report, img);
      triggerDownload();
    };
    img.onerror = () => {
      drawEvidenceCard(ctx, report, null);
      triggerDownload();
    };
    img.src = report.snapshotDataUrl;
    return;
  }

  drawEvidenceCard(ctx, report, null);
  triggerDownload();
}
