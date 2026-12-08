import type { NightConfig, ObjectiveSnapshot } from '../world/objectives';

/**
 * Displays current Night number and objective progress (Fuses, Keycards, Breaker, Exit).
 */
export class ObjectivesHud {
  private readonly root: HTMLDivElement;

  constructor() {
    this.root = document.createElement('div');
    this.root.className = 'objectives-hud';
    document.body.appendChild(this.root);
  }

  update(snap: ObjectiveSnapshot, night: NightConfig): void {
    const keyLines = night.keycards.map((k) => {
      const owned = snap.collectedKeycards.includes(k.id);
      return `${owned ? '[✓]' : '[ ]'} ${k.label}`;
    });

    const lines = [
      night.title.toUpperCase(),
      `Fuses Installed: ${snap.installedFuses} / ${snap.requiredFuses} (Carrying: ${snap.carriedFuses})`,
      ...keyLines,
      snap.exitUnlocked
        ? `[✓] Breaker Restored — Escape via Research Lab North Exit!`
        : `[ ] Install Fuses at Generator Bay Breaker`,
    ];
    this.root.textContent = lines.join('\n');
  }

  dispose(): void {
    this.root.remove();
  }
}
