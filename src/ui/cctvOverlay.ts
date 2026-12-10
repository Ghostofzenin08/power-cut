import type { CctvCameraDef } from '../world/cctvSystem';

/**
 * Green-phosphor CRT surveillance overlay shown while operating the Security Terminal.
 */
export class CctvOverlay {
  private readonly root: HTMLDivElement;
  private readonly headerEl: HTMLDivElement;
  private readonly footerEl: HTMLDivElement;

  constructor() {
    this.root = document.createElement('div');
    this.root.className = 'cctv-overlay';
    this.root.style.display = 'none';

    this.headerEl = document.createElement('div');
    this.headerEl.className = 'cctv-header';

    this.footerEl = document.createElement('div');
    this.footerEl.className = 'cctv-footer';

    this.root.append(this.headerEl, this.footerEl);
    document.body.appendChild(this.root);
  }

  setVisible(visible: boolean): void {
    this.root.style.display = visible ? 'flex' : 'none';
  }

  update(cam: CctvCameraDef, irOn: boolean): void {
    this.headerEl.textContent = `● REC  |  ${cam.code}: ${cam.label.toUpperCase()}  |  IR FLOODLIGHT: ${irOn ? 'ON (FREEZING)' : 'OFF'}`;
    this.footerEl.textContent =
      '[A / D] Switch Camera  •  [F] Toggle IR Floodlight  •  [E / P] Exit Monitor';
  }

  dispose(): void {
    this.root.remove();
  }
}
