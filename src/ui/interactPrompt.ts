/**
 * Precision 4-bracket expanding crosshair reticle, SVG radial hold-to-interact ring,
 * and tactile hardware-keycap interaction prompt (zero boxed toast chrome).
 */
export class InteractPrompt {
  private readonly crosshair: HTMLDivElement;
  private readonly ringSvg: SVGSVGElement;
  private readonly ringCircle: SVGCircleElement;
  private readonly label: HTMLDivElement;
  private readonly circumference = 2 * Math.PI * 16;
  private lastPromptText: string | null = null;

  constructor() {
    this.crosshair = document.createElement('div');
    this.crosshair.className = 'crosshair';
    this.crosshair.innerHTML =
      '<span class="reticle-dot"></span>' +
      '<span class="reticle-c tl"></span><span class="reticle-c tr"></span>' +
      '<span class="reticle-c bl"></span><span class="reticle-c br"></span>';
    document.body.appendChild(this.crosshair);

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
    bg.setAttribute('stroke', 'rgba(235, 228, 214, 0.16)');
    bg.setAttribute('stroke-width', '2.2');

    this.ringCircle = document.createElementNS(ns, 'circle');
    this.ringCircle.setAttribute('cx', '20');
    this.ringCircle.setAttribute('cy', '20');
    this.ringCircle.setAttribute('r', '16');
    this.ringCircle.setAttribute('fill', 'none');
    this.ringCircle.setAttribute('stroke', '#e5a63c');
    this.ringCircle.setAttribute('stroke-width', '2.6');
    this.ringCircle.setAttribute('stroke-linecap', 'butt');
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
    if (text === this.lastPromptText) return;
    this.lastPromptText = text;

    if (text === null) {
      this.label.style.display = 'none';
      this.crosshair.classList.remove('active');
      return;
    }

    // Format [E], [Tap E], [Hold E], [Q] tokens cleanly into mechanical keycap badges
    this.label.textContent = '';
    const isLocked = text.startsWith('LOCKED');
    this.label.classList.toggle('locked', isLocked);

    const tokenRegex = /\[([^\]]+)\]/g;
    let cursor = 0;
    let match: RegExpExecArray | null;
    while ((match = tokenRegex.exec(text)) !== null) {
      if (match.index > cursor) {
        const span = document.createElement('span');
        span.textContent = text.slice(cursor, match.index);
        this.label.appendChild(span);
      }
      const kbd = document.createElement('kbd');
      kbd.className = 'keycap';
      kbd.textContent = match[1] ?? '';
      this.label.appendChild(kbd);
      cursor = match.index + match[0].length;
    }
    if (cursor < text.length) {
      const tail = document.createElement('span');
      tail.textContent = text.slice(cursor);
      this.label.appendChild(tail);
    }

    this.label.style.display = 'flex';
    this.crosshair.classList.add('active');
  }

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
