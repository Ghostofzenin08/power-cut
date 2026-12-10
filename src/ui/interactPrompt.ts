/**
 * Minimal center crosshair + contextual interaction prompt ([E] Open/Close).
 */
export class InteractPrompt {
  private readonly crosshair: HTMLDivElement;
  private readonly label: HTMLDivElement;

  constructor() {
    this.crosshair = document.createElement('div');
    this.crosshair.className = 'crosshair';
    document.body.appendChild(this.crosshair);

    this.label = document.createElement('div');
    this.label.className = 'interact-prompt';
    this.label.style.display = 'none';
    document.body.appendChild(this.label);
  }

  setHudVisible(visible: boolean): void {
    this.crosshair.style.display = visible ? 'block' : 'none';
    if (!visible) {
      this.label.style.display = 'none';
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

  dispose(): void {
    this.crosshair.remove();
    this.label.remove();
  }
}
