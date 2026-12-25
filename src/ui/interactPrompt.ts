/**
 * Center crosshair + radial SVG hold-to-interact progress ring + contextual prompt ([E]).
 */
export class InteractPrompt {
  private readonly crosshair: HTMLDivElement;
  private readonly ringSvg: SVGSVGElement;
  private readonly ringCircle: SVGCircleElement;
  private readonly label: HTMLDivElement;
  private readonly circumference = 2 * Math.PI * 16;

  constructor() {
    this.crosshair = document.createElement('div');
    this.crosshair.className = 'crosshair';
    document.body.appendChild(this.crosshair);

    // Circular radial progress ring shown during hold-to-refuel / breaker install / slow door peek
    const ns = 'http://www.w3.org/2000/svg';
    this.ringSvg = document.createElementNS(ns, 'svg');
    this.ringSvg.setAttribute('class', 'hold-ring');
    this.ringSvg.setAttribute('viewBox', '0 0 40 40');
    this.ringSvg.style.display = 'none';

    const bg = document.createElementNS(ns, 'circle');
    bg.setAttribute('cx', '20');
    bg.setAttribute('cy', '20');
    bg.setAttribute('r', '16');
    bg.setAttribute('fill', 'none');
    bg.setAttribute('stroke', 'rgba(148, 163, 184, 0.28)');
    bg.setAttribute('stroke-width', '3');

    this.ringCircle = document.createElementNS(ns, 'circle');
    this.ringCircle.setAttribute('cx', '20');
    this.ringCircle.setAttribute('cy', '20');
    this.ringCircle.setAttribute('r', '16');
    this.ringCircle.setAttribute('fill', 'none');
    this.ringCircle.setAttribute('stroke', '#f59e0b');
    this.ringCircle.setAttribute('stroke-width', '3.2');
    this.ringCircle.setAttribute('stroke-linecap', 'round');
    this.ringCircle.setAttribute('stroke-dasharray', String(this.circumference));
    this.ringCircle.setAttribute('stroke-dashoffset', String(this.circumference));
    this.ringCircle.setAttribute('transform', 'rotate(-90 20 20)');

    this.ringSvg.append(bg, this.ringCircle);
    document.body.appendChild(this.ringSvg);

    this.label = document.createElement('div');
    this.label.className = 'interact-prompt';
    this.label.style.display = 'none';
    document.body.appendChild(this.label);
  }

  setHudVisible(visible: boolean): void {
    this.crosshair.style.display = visible ? 'block' : 'none';
    if (!visible) {
      this.label.style.display = 'none';
      this.ringSvg.style.display = 'none';
    }
  }

  setPrompt(text: string | null): void {
    if (text === null) {
      this.label.style.display = 'none';
      this.crosshair.classList.remove('active');
    } else {
      this.label.textContent = text;
      this.label.style.display = 'block';
      this.crosshair.classList.add('active');
    }
  }

  /** Shows/updates the circular radial ring around the crosshair (0..1), or hides when null/0. */
  setHoldProgress(progress: number | null): void {
    if (progress === null || progress <= 0.01) {
      this.ringSvg.style.display = 'none';
      return;
    }
    const clamped = Math.max(0, Math.min(1, progress));
    this.ringSvg.style.display = 'block';
    this.ringCircle.setAttribute(
      'stroke-dashoffset',
      String(this.circumference * (1 - clamped)),
    );
  }

  dispose(): void {
    this.crosshair.remove();
    this.ringSvg.remove();
    this.label.remove();
  }
}
