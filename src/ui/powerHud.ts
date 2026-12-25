import type { PowerSnapshot } from '../power/powerGrid';

export interface HudTelemetryExtras {
  staminaPercent?: number;
  isExhausted?: boolean;
  tension?: number;
  elapsedTime?: number;
  flaresRemaining?: number;
  strobeReady?: boolean;
  strobeCooldown?: number;
  roomStates?: readonly { code: string; lit: boolean }[];
  hiding?: boolean;
}

/**
 * Top-right industrial survival telemetry HUD displaying:
 * - Animated ECG Heartbeat Monitor (reacts to threat tension & exhaustion)
 * - Generator Fuel, Power Load (W), Flashlight Battery + Strobe status, and Sprint Stamina
 * - Emergency Flare count + 5-Sector Lighting Matrix
 * - Brownout / Surge / Blackout critical alerts
 */
export class PowerHud {
  private readonly root: HTMLDivElement;
  private readonly ecgCanvas: HTMLCanvasElement;
  private readonly ecgCtx: CanvasRenderingContext2D | null;
  private readonly bpmLabel: HTMLSpanElement;
  private readonly fuelFill: HTMLDivElement;
  private readonly fuelText: HTMLSpanElement;
  private readonly loadFill: HTMLDivElement;
  private readonly loadText: HTMLSpanElement;
  private readonly batteryFill: HTMLDivElement;
  private readonly batteryText: HTMLSpanElement;
  private readonly staminaFill: HTMLDivElement;
  private readonly staminaText: HTMLSpanElement;
  private readonly tacticalRow: HTMLDivElement;
  private readonly sectorStrip: HTMLDivElement;
  private readonly alertBox: HTMLDivElement;
  private readonly ecgHistory: number[] = [];
  private lastEcgTime = -1;

  constructor() {
    this.root = document.createElement('div');
    this.root.className = 'power-hud';

    // Live ECG Heartbeat Header
    const ecgHeader = document.createElement('div');
    ecgHeader.className = 'ecg-panel';

    const ecgMeta = document.createElement('div');
    ecgMeta.className = 'ecg-meta';
    const ecgTitle = document.createElement('span');
    ecgTitle.textContent = 'BIOMETRIC ECG';
    this.bpmLabel = document.createElement('span');
    this.bpmLabel.className = 'ecg-bpm';
    this.bpmLabel.textContent = '68 BPM';
    ecgMeta.append(ecgTitle, this.bpmLabel);

    this.ecgCanvas = document.createElement('canvas');
    this.ecgCanvas.width = 256;
    this.ecgCanvas.height = 30;
    this.ecgCanvas.className = 'ecg-canvas';
    this.ecgCtx = this.ecgCanvas.getContext('2d');
    for (let i = 0; i < 64; i++) this.ecgHistory.push(0);

    ecgHeader.append(ecgMeta, this.ecgCanvas);

    const makeRow = (
      title: string,
    ): { row: HTMLDivElement; fill: HTMLDivElement; value: HTMLSpanElement } => {
      const row = document.createElement('div');
      row.className = 'hud-row';

      const header = document.createElement('div');
      header.className = 'hud-header';
      const label = document.createElement('span');
      label.textContent = title;
      const value = document.createElement('span');
      header.append(label, value);

      const track = document.createElement('div');
      track.className = 'hud-bar-track';
      const fill = document.createElement('div');
      fill.className = 'hud-bar-fill';
      track.appendChild(fill);

      row.append(header, track);
      return { row, fill, value };
    };

    const fuelRow = makeRow('GENERATOR FUEL');
    this.fuelFill = fuelRow.fill;
    this.fuelText = fuelRow.value;

    const loadRow = makeRow('POWER LOAD');
    this.loadFill = loadRow.fill;
    this.loadText = loadRow.value;

    const battRow = makeRow('FLASHLIGHT');
    this.batteryFill = battRow.fill;
    this.batteryText = battRow.value;

    const stamRow = makeRow('STAMINA');
    this.staminaFill = stamRow.fill;
    this.staminaText = stamRow.value;

    this.tacticalRow = document.createElement('div');
    this.tacticalRow.className = 'hud-tactical-row';

    this.sectorStrip = document.createElement('div');
    this.sectorStrip.className = 'hud-sector-strip';

    this.alertBox = document.createElement('div');
    this.alertBox.className = 'hud-alert';
    this.alertBox.style.display = 'none';

    this.root.append(
      ecgHeader,
      fuelRow.row,
      loadRow.row,
      battRow.row,
      stamRow.row,
      this.tacticalRow,
      this.sectorStrip,
      this.alertBox,
    );
    document.body.appendChild(this.root);
  }

  setVisible(visible: boolean): void {
    this.root.style.display = visible ? 'flex' : 'none';
  }

  update(
    power: PowerSnapshot,
    batteryPercent: number,
    flashlightOn: boolean,
    extras: HudTelemetryExtras = {},
  ): void {
    // Fuel
    this.fuelFill.style.width = `${power.fuelPercent.toFixed(1)}%`;
    this.fuelFill.style.background =
      power.fuelPercent > 35
        ? 'linear-gradient(90deg, #16a34a, #4ade80)'
        : power.fuelPercent > 15
          ? 'linear-gradient(90deg, #ca8a04, #facc15)'
          : 'linear-gradient(90deg, #b91c1c, #ef4444)';
    this.fuelText.textContent = `${power.fuelPercent.toFixed(0)}%`;

    // Load
    this.loadFill.style.width = `${power.loadPercent.toFixed(1)}%`;
    this.loadFill.style.background =
      power.loadPercent < 70
        ? 'linear-gradient(90deg, #0284c7, #38bdf8)'
        : power.loadPercent < 90
          ? 'linear-gradient(90deg, #d97706, #facc15)'
          : 'linear-gradient(90deg, #dc2626, #f97316)';
    this.loadText.textContent = `${power.loadWatts} / ${power.capacityWatts} W`;

    // Flashlight
    this.batteryFill.style.width = `${batteryPercent.toFixed(1)}%`;
    this.batteryFill.style.background =
      batteryPercent > 20
        ? 'linear-gradient(90deg, #eab308, #fef08a)'
        : 'linear-gradient(90deg, #b91c1c, #f87171)';
    this.batteryText.textContent = `${batteryPercent.toFixed(0)}% ${flashlightOn ? '(ON)' : '(OFF)'}`;

    // Stamina
    const stam = extras.staminaPercent ?? 100;
    const exhausted = extras.isExhausted ?? false;
    this.staminaFill.style.width = `${stam.toFixed(1)}%`;
    this.staminaFill.style.background = exhausted
      ? 'linear-gradient(90deg, #b91c1c, #f87171)'
      : 'linear-gradient(90deg, #0ea5e9, #67e8f9)';
    this.staminaText.textContent = exhausted ? 'EXHAUSTED' : `${stam.toFixed(0)}%`;

    // Flares & Strobe Burst tactical status
    const flares = extras.flaresRemaining ?? 3;
    const flareDots = Array.from({ length: 3 }, (_, i) => (i < flares ? '●' : '○')).join(' ');
    const strobeText = extras.strobeReady
      ? 'STROBE [RMB]: RDY'
      : `STROBE: ${(extras.strobeCooldown ?? 0).toFixed(0)}s`;
    this.tacticalRow.textContent = `FLARES [G]: ${flareDots}  |  ${strobeText}`;

    // Sector Lighting Matrix
    if (extras.roomStates && extras.roomStates.length > 0) {
      this.sectorStrip.innerHTML = extras.roomStates
        .map(
          (r) =>
            `<span class="sector-chip${r.lit ? ' lit' : ''}">${r.code}</span>`,
        )
        .join('');
    }

    // Animated ECG Heartbeat Monitor (throttled ~30 Hz)
    const tension = extras.tension ?? 0;
    const elapsed = extras.elapsedTime ?? 0;
    const bpm = Math.round(68 + tension * 94 + (exhausted ? 18 : 0));
    this.bpmLabel.textContent = extras.hiding ? `${bpm} BPM • HIDING` : `${bpm} BPM`;
    const ecgColor = tension > 0.62 ? '#f87171' : tension > 0.28 ? '#fbbf24' : '#4ade80';
    this.bpmLabel.style.color = ecgColor;

    if (this.ecgCtx && (this.lastEcgTime < 0 || elapsed - this.lastEcgTime >= 0.033)) {
      this.lastEcgTime = elapsed;
      const beatRate = bpm / 60;
      const phase = (elapsed * beatRate) % 1;
      let sample = 0;
      if (phase > 0.1 && phase < 0.16) sample = 0.25;
      else if (phase >= 0.2 && phase < 0.24) sample = -0.3;
      else if (phase >= 0.24 && phase < 0.29) sample = 1.0;
      else if (phase >= 0.29 && phase < 0.34) sample = -0.55;
      else if (phase >= 0.42 && phase < 0.54) sample = 0.35 * Math.sin(((phase - 0.42) / 0.12) * Math.PI);
      else sample = (Math.sin(elapsed * 29) * 0.04) * (0.3 + tension);

      this.ecgHistory.push(sample);
      if (this.ecgHistory.length > 64) this.ecgHistory.shift();
      this.drawEcg(ecgColor);
    }

    // Alerts
    if (power.isBlackout) {
      this.alertBox.textContent = 'BLACKOUT — GENERATOR DEPLETED';
      this.alertBox.className = 'hud-alert critical';
      this.alertBox.style.display = 'block';
    } else if (power.activeEvent === 'brownout') {
      this.alertBox.textContent = `BROWNOUT (${power.eventTimeRemaining.toFixed(0)}s) — CAPACITY REDUCED`;
      this.alertBox.className = 'hud-alert warn';
      this.alertBox.style.display = 'block';
    } else if (power.activeEvent === 'surge') {
      this.alertBox.textContent = `POWER SURGE (${power.eventTimeRemaining.toFixed(0)}s) — HIGH DRAW`;
      this.alertBox.className = 'hud-alert warn';
      this.alertBox.style.display = 'block';
    } else {
      this.alertBox.style.display = 'none';
    }
  }

  private drawEcg(strokeColor: string): void {
    const ctx = this.ecgCtx;
    if (!ctx) return;
    const w = this.ecgCanvas.width;
    const h = this.ecgCanvas.height;

    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.55);
    ctx.lineTo(w, h * 0.55);
    ctx.stroke();

    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    const len = this.ecgHistory.length;
    for (let i = 0; i < len; i++) {
      const x = (i / (len - 1)) * w;
      const y = h * 0.58 - (this.ecgHistory[i] ?? 0) * (h * 0.42);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  dispose(): void {
    this.root.remove();
  }
}
