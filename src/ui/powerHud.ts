import type { PowerSnapshot } from '../power/powerGrid';

/**
 * Top-right survival HUD displaying Generator Fuel, Power Load, Flashlight Battery,
 * and active Brownout / Surge / Blackout alerts.
 */
export class PowerHud {
  private readonly root: HTMLDivElement;
  private readonly fuelFill: HTMLDivElement;
  private readonly fuelText: HTMLSpanElement;
  private readonly loadFill: HTMLDivElement;
  private readonly loadText: HTMLSpanElement;
  private readonly batteryFill: HTMLDivElement;
  private readonly batteryText: HTMLSpanElement;
  private readonly alertBox: HTMLDivElement;

  constructor() {
    this.root = document.createElement('div');
    this.root.className = 'power-hud';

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

    this.alertBox = document.createElement('div');
    this.alertBox.className = 'hud-alert';
    this.alertBox.style.display = 'none';

    this.root.append(fuelRow.row, loadRow.row, battRow.row, this.alertBox);
    document.body.appendChild(this.root);
  }

  setVisible(visible: boolean): void {
    this.root.style.display = visible ? 'flex' : 'none';
  }

  update(power: PowerSnapshot, batteryPercent: number, flashlightOn: boolean): void {
    // Fuel
    this.fuelFill.style.width = `${power.fuelPercent.toFixed(1)}%`;
    this.fuelFill.style.background =
      power.fuelPercent > 35 ? '#4ade80' : power.fuelPercent > 15 ? '#facc15' : '#ef4444';
    this.fuelText.textContent = `${power.fuelPercent.toFixed(0)}%`;

    // Load
    this.loadFill.style.width = `${power.loadPercent.toFixed(1)}%`;
    this.loadFill.style.background =
      power.loadPercent < 70 ? '#38bdf8' : power.loadPercent < 90 ? '#facc15' : '#f97316';
    this.loadText.textContent = `${power.loadWatts} / ${power.capacityWatts} W`;

    // Flashlight
    this.batteryFill.style.width = `${batteryPercent.toFixed(1)}%`;
    this.batteryFill.style.background = batteryPercent > 20 ? '#fde047' : '#ef4444';
    this.batteryText.textContent = `${batteryPercent.toFixed(0)}% ${flashlightOn ? '(ON)' : '(OFF)'}`;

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

  dispose(): void {
    this.root.remove();
  }
}
