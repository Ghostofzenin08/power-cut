import type { CctvCameraDef } from '../world/cctvSystem';

/**
 * Tactical green-phosphor CRT surveillance overlay with live REC timestamp,
 * clickable [1-4] camera selector strip, motion-detection threat indicator,
 * and zero overlap with the F3 debug box or bottom hints.
 */
export class CctvOverlay {
  private readonly root: HTMLDivElement;
  private readonly headerEl: HTMLDivElement;
  private readonly motionBadge: HTMLDivElement;
  private readonly camStrip: HTMLDivElement;
  private readonly footerEl: HTMLDivElement;
  private readonly camButtons: HTMLButtonElement[] = [];

  constructor(
    cameras: readonly CctvCameraDef[] = [],
    onSelectCamera?: (index: number) => void,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'cctv-overlay';
    this.root.style.display = 'none';

    const topGroup = document.createElement('div');
    topGroup.className = 'cctv-top-bar';

    this.headerEl = document.createElement('div');
    this.headerEl.className = 'cctv-header';

    this.motionBadge = document.createElement('div');
    this.motionBadge.className = 'cctv-motion-badge';
    this.motionBadge.textContent = '⚠ MOTION DETECTED IN SECTOR';
    this.motionBadge.style.display = 'none';

    topGroup.append(this.headerEl, this.motionBadge);

    const bottomGroup = document.createElement('div');
    bottomGroup.className = 'cctv-bottom-group';

    this.camStrip = document.createElement('div');
    this.camStrip.className = 'cctv-cam-strip';
    cameras.forEach((cam, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cctv-cam-btn';
      btn.textContent = `[${idx + 1}] ${cam.label.toUpperCase()}`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        onSelectCamera?.(idx);
      });
      this.camButtons.push(btn);
      this.camStrip.appendChild(btn);
    });

    this.footerEl = document.createElement('div');
    this.footerEl.className = 'cctv-footer';

    bottomGroup.append(this.camStrip, this.footerEl);
    this.root.append(topGroup, bottomGroup);
    document.body.appendChild(this.root);
  }

  setVisible(visible: boolean): void {
    this.root.style.display = visible ? 'flex' : 'none';
    document.body.classList.toggle('cctv-active', visible);
  }

  update(
    cam: CctvCameraDef,
    irOn: boolean,
    elapsedSeconds = 0,
    motionDetected = false,
  ): void {
    const mins = Math.floor(elapsedSeconds / 60)
      .toString()
      .padStart(2, '0');
    const secs = Math.floor(elapsedSeconds % 60)
      .toString()
      .padStart(2, '0');
    const blink = Math.floor(elapsedSeconds * 2) % 2 === 0 ? '●' : '○';

    this.headerEl.textContent = `${blink} REC ${mins}:${secs}  |  ${cam.code}: ${cam.label.toUpperCase()}  |  IR: ${irOn ? 'ON' : 'OFF'}`;
    this.motionBadge.style.display = motionDetected ? 'block' : 'none';
    this.footerEl.textContent =
      '[1-4 / A-D] Switch Camera  •  [F] IR Floodlight  •  [E / P] Exit Monitor';

    this.camButtons.forEach((btn, idx) => {
      const isCurrent = cam.code.endsWith(`0${idx + 1}`);
      btn.classList.toggle('active', isCurrent);
    });
  }

  dispose(): void {
    this.root.remove();
  }
}
