/**
 * Accessible closed-caption overlay for spatial audio cues and power alerts.
 */
export class SubtitlesOverlay {
  private readonly root: HTMLDivElement;
  private enabled = true;
  private activeText = '';
  private timeLeft = 0;

  constructor() {
    this.root = document.createElement('div');
    this.root.className = 'subtitles-overlay';
    this.root.style.display = 'none';
    document.body.appendChild(this.root);
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.root.style.display = 'none';
    }
  }

  push(caption: string, duration = 2.2): void {
    if (!this.enabled) return;
    this.activeText = caption;
    this.timeLeft = duration;
    this.root.textContent = caption;
    this.root.style.display = 'block';
  }

  update(dt: number): void {
    if (!this.enabled || this.timeLeft <= 0) return;
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.activeText = '';
      this.root.style.display = 'none';
    } else {
      this.root.textContent = this.activeText;
    }
  }

  dispose(): void {
    this.root.remove();
  }
}
