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
 * Split-corner frameless industrial horror HUD:
 * - Top-Right: Facility Grid Telemetry (live Biometric ECG trace, ultra-thin fuel/load meters, 5-sector power pips, alerts)
 * - Bottom-Left: Belt Gear & Vitals (flashlight charge, strobe status, geometric flare pips, auto-fading stamina bar, tactile keycaps)
 */
export class PowerHud {
  private readonly gridRoot: HTMLDivElement;
  private readonly gearRoot: HTMLDivElement;
  private readonly ecgCanvas: HTMLCanvasElement;
  private readonly ecgCtx: CanvasRenderingContext2D | null;
  private readonly bpmLabel: HTMLSpanElement;
  private readonly fuelFill: HTMLDivElement;
  private readonly fuelText: HTMLSpanElement;
  private readonly loadFill: HTMLDivElement;
  private readonly loadText: HTMLSpanElement;
  private readonly sectorStrip: HTMLDivElement;
  private readonly alertBox: HTMLDivElement;

  private readonly batteryFill: HTMLDivElement;
  private readonly batteryText: HTMLSpanElement;
  private readonly strobeBadge: HTMLSpanElement;
  private readonly flareRack: HTMLDivElement;
  private readonly staminaWrap: HTMLDivElement;
  private readonly staminaFill: HTMLDivElement;
  private readonly staminaText: HTMLSpanElement;

  private readonly ecgHistory: number[] = [];
  private lastEcgTime = -1;
  private lastSectorKey = '';
  private lastFlareCount = -1;

  constructor() {
    // --- TOP-RIGHT: FACILITY GRID TELEMETRY ---
    this.gridRoot = document.createElement('div');
    this.gridRoot.className = 'hud-grid-cluster';

    const ecgWrap = document.createElement('div');
    ecgWrap.className = 'ecg-strip';
    const ecgHead = document.createElement('div');
    ecgHead.className = 'hud-micro-head';
    const ecgTitle = document.createElement('span');
    ecgTitle.textContent = 'BIOMETRIC';
    this.bpmLabel = document.createElement('span');
    this.bpmLabel.className = 'ecg-bpm';
    this.bpmLabel.textContent = '68 BPM';
    ecgHead.append(ecgTitle, this.bpmLabel);

    this.ecgCanvas = document.createElement('canvas');
    this.ecgCanvas.width = 240;
    this.ecgCanvas.height = 24;
    this.ecgCanvas.className = 'ecg-canvas';
    this.ecgCtx = this.ecgCanvas.getContext('2d');
    for (let i = 0; i < 64; i++) this.ecgHistory.push(0);
    ecgWrap.append(ecgHead, this.ecgCanvas);

    const makeThinMeter = (
      title: string,
    ): { wrap: HTMLDivElement; fill: HTMLDivElement; value: HTMLSpanElement } => {
      const wrap = document.createElement('div');
      wrap.className = 'hud-meter';
      const head = document.createElement('div');
      head.className = 'hud-micro-head';
      const lbl = document.createElement('span');
      lbl.textContent = title;
      const val = document.createElement('span');
      val.className = 'hud-num';
      head.append(lbl, val);

      const track = document.createElement('div');
      track.className = 'hud-track';
      const fill = document.createElement('div');
      fill.className = 'hud-fill';
      track.appendChild(fill);

      wrap.append(head, track);
      return { wrap, fill, value: val };
    };

    const fuelMeter = makeThinMeter('GRID FUEL');
    this.fuelFill = fuelMeter.fill;
    this.fuelText = fuelMeter.value;

    const loadMeter = makeThinMeter('LOAD DRAW');
    this.loadFill = loadMeter.fill;
    this.loadText = loadMeter.value;

    this.sectorStrip = document.createElement('div');
    this.sectorStrip.className = 'hud-sector-matrix';

    this.alertBox = document.createElement('div');
    this.alertBox.className = 'hud-alert';
    this.alertBox.style.display = 'none';

    this.gridRoot.append(
      ecgWrap,
      fuelMeter.wrap,
      loadMeter.wrap,
      this.sectorStrip,
      this.alertBox,
    );
    document.body.appendChild(this.gridRoot);

    // --- BOTTOM-LEFT: BELT GEAR & VITALS ---
    this.gearRoot = document.createElement('div');
    this.gearRoot.className = 'hud-gear-cluster';

    const stamMeter = makeThinMeter('STAMINA');
    this.staminaWrap = stamMeter.wrap;
    this.staminaWrap.classList.add('stamina-dynamic');
    this.staminaFill = stamMeter.fill;
    this.staminaText = stamMeter.value;

    const battMeter = makeThinMeter('TORCH CELL');
    this.batteryFill = battMeter.fill;
    this.batteryText = battMeter.value;

    const beltRow = document.createElement('div');
    beltRow.className = 'hud-belt-row';

    const flareGroup = document.createElement('div');
    flareGroup.className = 'hud-flare-group';
    const flareKey = document.createElement('kbd');
    flareKey.className = 'keycap sm';
    flareKey.textContent = 'G';
    this.flareRack = document.createElement('div');
    this.flareRack.className = 'flare-pips';
    flareGroup.append(flareKey, this.flareRack);

    this.strobeBadge = document.createElement('span');
    this.strobeBadge.className = 'strobe-indicator';

    beltRow.append(flareGroup, this.strobeBadge);

    const hintStrip = document.createElement('div');
    hintStrip.className = 'hud-key-whisper';
    hintStrip.innerHTML =
      '<kbd class="keycap sm">TAB</kbd><span>MAP</span>' +
      '<kbd class="keycap sm">U</kbd><span>UV</span>' +
      '<kbd class="keycap sm">P</kbd><span>MENU</span>';

    this.gearRoot.append(this.staminaWrap, battMeter.wrap, beltRow, hintStrip);
    document.body.appendChild(this.gearRoot);
  }

  setVisible(visible: boolean): void {
    const mode = visible ? 'flex' : 'none';
    this.gridRoot.style.display = mode;
    this.gearRoot.style.display = mode;
  }

  update(
    power: PowerSnapshot,
    batteryPercent: number,
    flashlightOn: boolean,
    extras: HudTelemetryExtras = {},
  ): void {
    const fuelCrit = power.fuelPercent <= 20;
    this.fuelFill.style.width = `${power.fuelPercent.toFixed(1)}%`;
    this.fuelFill.dataset['tone'] = fuelCrit ? 'danger' : 'bone';
    this.fuelText.textContent = `${power.fuelPercent.toFixed(0)}%`;
    this.fuelText.classList.toggle('danger', fuelCrit);

    const loadHigh = power.loadPercent >= 88;
    this.loadFill.style.width = `${power.loadPercent.toFixed(1)}%`;
    this.loadFill.dataset['tone'] = loadHigh ? 'amber' : 'bone';
    this.loadText.textContent = `${power.loadWatts} / ${power.capacityWatts} W`;
    this.loadText.classList.toggle('warn', loadHigh);

    const battCrit = batteryPercent <= 20;
    this.batteryFill.style.width = `${batteryPercent.toFixed(1)}%`;
    this.batteryFill.dataset['tone'] = battCrit ? 'danger' : flashlightOn ? 'amber' : 'muted';
    this.batteryText.textContent = `${batteryPercent.toFixed(0)}%  ${flashlightOn ? 'ON' : 'OFF'}`;
    this.batteryText.classList.toggle('danger', battCrit);

    // Dynamic auto-hiding stamina bar (appears cleanly only when draining/recovering)
    const stam = extras.staminaPercent ?? 100;
    const exhausted = extras.isExhausted ?? false;
    const showStamina = stam < 99.2 || exhausted;
    this.staminaWrap.classList.toggle('visible', showStamina);
    this.staminaFill.style.width = `${stam.toFixed(1)}%`;
    this.staminaFill.dataset['tone'] = exhausted ? 'danger' : 'bone';
    this.staminaText.textContent = exhausted ? 'EXHAUSTED' : `${stam.toFixed(0)}%`;
    this.staminaText.classList.toggle('danger', exhausted);

    // Geometric Chemical Flare pips
    const flares = extras.flaresRemaining ?? 3;
    if (flares !== this.lastFlareCount) {
      this.lastFlareCount = flares;
      this.flareRack.innerHTML = '';
      for (let i = 0; i < 3; i++) {
        const pip = document.createElement('span');
        pip.className = `flare-pip${i < flares ? ' armed' : ''}`;
        this.flareRack.appendChild(pip);
      }
    }

    // Strobe Burst hardware badge
    const strobeRdy = Boolean(extras.strobeReady);
    this.strobeBadge.classList.toggle('ready', strobeRdy);
    this.strobeBadge.innerHTML = strobeRdy
      ? '<kbd class="keycap sm">RMB</kbd> STROBE'
      : `STROBE ${(extras.strobeCooldown ?? 0).toFixed(0)}S`;

    // 5-Sector Power Matrix
    if (extras.roomStates && extras.roomStates.length > 0) {
      const sKey = extras.roomStates.map((r) => `${r.code}:${r.lit ? 1 : 0}`).join('|');
      if (sKey !== this.lastSectorKey) {
        this.lastSectorKey = sKey;
        this.sectorStrip.innerHTML = extras.roomStates
          .map(
            (r) =>
              `<div class="sector-cell${r.lit ? ' lit' : ''}"><span>${r.code}</span><i class="sector-dot"></i></div>`,
          )
          .join('');
      }
    }

    // Restrained Biometric ECG trace (phosphor green calm -> tungsten tense -> crimson critical)
    const tension = extras.tension ?? 0;
    const elapsed = extras.elapsedTime ?? 0;
    const bpm = Math.round(68 + tension * 94 + (exhausted ? 18 : 0));
    this.bpmLabel.textContent = extras.hiding ? `${bpm} BPM · CONCEALED` : `${bpm} BPM`;
    const ecgColor = tension > 0.62 ? '#d93829' : tension > 0.28 ? '#e5a63c' : '#72d69b';
    this.bpmLabel.style.color = ecgColor;

    if (this.ecgCtx && (this.lastEcgTime < 0 || elapsed - this.lastEcgTime >= 0.033)) {
      this.lastEcgTime = elapsed;
      const beatRate = bpm / 60;
      const phase = (elapsed * beatRate) % 1;
      let sample = 0;
      if (phase > 0.1 && phase < 0.16) sample = 0.24;
      else if (phase >= 0.2 && phase < 0.24) sample = -0.28;
      else if (phase >= 0.24 && phase < 0.29) sample = 1.0;
      else if (phase >= 0.29 && phase < 0.34) sample = -0.52;
      else if (phase >= 0.42 && phase < 0.54)
        sample = 0.32 * Math.sin(((phase - 0.42) / 0.12) * Math.PI);
      else sample = Math.sin(elapsed * 29) * 0.03 * (0.3 + tension);

      this.ecgHistory.push(sample);
      if (this.ecgHistory.length > 64) this.ecgHistory.shift();
      this.drawEcg(ecgColor);
    }

    // Power Grid Critical Alerts
    if (power.isBlackout) {
      this.alertBox.textContent = 'GRID BLACKOUT — GENERATOR DEPLETED';
      this.alertBox.className = 'hud-alert critical';
      this.alertBox.style.display = 'block';
    } else if (power.activeEvent === 'brownout') {
      this.alertBox.textContent = `BROWNOUT · ${power.eventTimeRemaining.toFixed(0)}S`;
      this.alertBox.className = 'hud-alert warn';
      this.alertBox.style.display = 'block';
    } else if (power.activeEvent === 'surge') {
      this.alertBox.textContent = `POWER SURGE · ${power.eventTimeRemaining.toFixed(0)}S`;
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
    ctx.strokeStyle = 'rgba(235, 228, 214, 0.09)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.56);
    ctx.lineTo(w, h * 0.56);
    ctx.stroke();

    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const len = this.ecgHistory.length;
    for (let i = 0; i < len; i++) {
      const x = (i / (len - 1)) * w;
      const y = h * 0.58 - (this.ecgHistory[i] ?? 0) * (h * 0.44);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  dispose(): void {
    this.gridRoot.remove();
    this.gearRoot.remove();
  }
}
