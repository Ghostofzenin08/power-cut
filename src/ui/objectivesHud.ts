import type { NightConfig, ObjectiveSnapshot } from '../world/objectives';

/**
 * Formats objective lines cleanly without awkward wrapping on 288px HUD panels.
 */
export function formatObjectiveLines(snap: ObjectiveSnapshot, night: NightConfig): string[] {
  const keyLines = night.keycards.map((k) => {
    const owned = snap.collectedKeycards.includes(k.id);
    return `${owned ? '[✓]' : '[ ]'} ${k.label}`;
  });

  return [
    night.title.toUpperCase(),
    `Fuses: ${snap.installedFuses}/${snap.requiredFuses} installed (Carry: ${snap.carriedFuses})`,
    ...keyLines,
    snap.exitUnlocked ? '[✓] Escape: Research Lab North Exit' : '[ ] Breaker: Generator Bay Panel',
  ];
}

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

  setVisible(visible: boolean): void {
    this.root.style.display = visible ? 'block' : 'none';
  }

  update(snap: ObjectiveSnapshot, night: NightConfig): void {
    this.root.textContent = formatObjectiveLines(snap, night).join('\n');
  }

  dispose(): void {
    this.root.remove();
  }
}
