import type { CctvCameraDef } from '../world/cctvSystem';

/**
 * Authentic analog broadcast security viewfinder for the 4-camera CCTV monitor:
 * hairline viewfinder corners, blinking red REC diode, channel timestamp,
 * motion-detection threat banner, and horizontal broadcast channel switcher.
 */
export class CctvOverlay {
  private readonly root: HTMLDivElement;
  private readonly recDot: HTMLSpanElement;
  private readonly metaText: HTMLSpanElement;
  private readonly irPill: HTMLSpanElement;
  private readonly motionBadge: HTMLDivElement;
  private readonly camButtons: HTMLButtonElement[] = [];

  constructor(
    cameras: readonly CctvCameraDef[] = [],
    onSelectCamera?: (index: number) => void,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'cctv-overlay';
    this.root.style.display = 'none';

    // Hairline optical viewfinder corners + faint center calibration crosshair
    const reticleLayer = document.createElement('div');
    reticleLayer.className = 'cctv-frame-ticks';
    reticleLayer.innerHTML =
      '<i class="vf tl"></i><i class="vf tr"></i><i class="vf bl"></i><i class="vf br"></i><i class="vf-center"></i>';

    const topBar = document.createElement('div');
    topBar.className = 'cctv-top-bar';

    const header = document.createElement('div');
    header.className = 'cctv-header';
    this.recDot = document.createElement('span');
    this.recDot.className = 'cctv-rec-dot';
    this.metaText = document.createElement('span');
    this.irPill = document.createElement('span');
    this.irPill.className = 'cctv-ir-pill';
    header.append(this.recDot, this.metaText, this.irPill);

    this.motionBadge = document.createElement('div');
    this.motionBadge.className = 'cctv-motion-badge';
    this.motionBadge.textContent = '! MOTION DETECTED IN SECTOR';
    this.motionBadge.style.display = 'none';

    topBar.append(header, this.motionBadge);

    const bottomGroup = document.createElement('div');
    bottomGroup.className = 'cctv-bottom-group';

    const camStrip = document.createElement('div');
    camStrip.className = 'cctv-cam-strip';
    cameras.forEach((cam, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cctv-cam-btn';
      btn.innerHTML = `<span class="cam-idx">0${idx + 1}</span><span>${cam.label.toUpperCase()}</span>`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        onSelectCamera?.(idx);
      });
      this.camButtons.push(btn);
      camStrip.appendChild(btn);
    });

    const footer = document.createElement('div');
    footer.className = 'cctv-footer';
    footer.innerHTML =
      '<kbd class="keycap sm">1-4</kbd><span>FEED</span>' +
      '<kbd class="keycap sm">F</kbd><span>IR FLOOD</span>' +
      '<kbd class="keycap sm">E</kbd><span>EXIT MONITOR</span>';

    bottomGroup.append(camStrip, footer);
    this.root.append(reticleLayer, topBar, bottomGroup);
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
    const blinkOn = Math.floor(elapsedSeconds * 2) % 2 === 0;

    this.recDot.classList.toggle('on', blinkOn);
    this.metaText.textContent = `REC  00:${mins}:${secs}  //  ${cam.code} ${cam.label.toUpperCase()}`;
    this.irPill.textContent = irOn ? 'IR FLOOD: ON' : 'IR FLOOD: OFF';
    this.irPill.classList.toggle('active', irOn);
    this.motionBadge.style.display = motionDetected ? 'block' : 'none';

    this.camButtons.forEach((btn, idx) => {
      const isCurrent = cam.code.endsWith(`0${idx + 1}`);
      btn.classList.toggle('active', isCurrent);
    });
  }

  dispose(): void {
    this.root.remove();
  }
}
