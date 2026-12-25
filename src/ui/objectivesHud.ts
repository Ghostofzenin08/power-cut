import type { NightConfig, ObjectiveSnapshot } from '../world/objectives';

/**
 * Formats objective lines cleanly (exported pure helper kept backward-compatible for unit tests).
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
 * Frameless top-left editorial mission directive displaying current Night shift objectives
 * with diamond status pips, tungsten accent rules, and zero bulky SaaS card borders.
 */
export class ObjectivesHud {
  private readonly root: HTMLDivElement;
  private lastKey = '';

  constructor() {
    this.root = document.createElement('div');
    this.root.className = 'objectives-hud';
    document.body.appendChild(this.root);
  }

  setVisible(visible: boolean): void {
    this.root.style.display = visible ? 'flex' : 'none';
  }

  update(snap: ObjectiveSnapshot, night: NightConfig): void {
    const key = `${night.nightNumber}|${snap.installedFuses}|${snap.carriedFuses}|${snap.collectedKeycards.join(',')}|${snap.exitUnlocked ? 1 : 0}`;
    if (key === this.lastKey) return;
    this.lastKey = key;

    const fusesDone = snap.installedFuses >= snap.requiredFuses;
    const rows: { done: boolean; text: string; highlight?: boolean }[] = [
      {
        done: fusesDone,
        text: `POWER FUSES  ${snap.installedFuses} / ${snap.requiredFuses}${snap.carriedFuses > 0 ? `  (+${snap.carriedFuses} HELD)` : ''}`,
      },
      ...night.keycards.map((k) => ({
        done: snap.collectedKeycards.includes(k.id),
        text: k.label.toUpperCase(),
      })),
      snap.exitUnlocked
        ? { done: false, text: 'ESCAPE VIA RESEARCH LAB AIRLOCK', highlight: true }
        : { done: false, text: 'RESTORE GENERATOR BAY BREAKER' },
    ];

    this.root.innerHTML = '';

    const header = document.createElement('div');
    header.className = 'obj-header';
    const tag = document.createElement('span');
    tag.className = 'obj-eyebrow';
    tag.textContent = `SHIFT 0${night.nightNumber}`;
    const title = document.createElement('span');
    title.className = 'obj-title';
    title.textContent = night.title.replace(/^Night \d+:\s*/i, '').toUpperCase();
    header.append(tag, title);

    const list = document.createElement('div');
    list.className = 'obj-list';
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = `obj-item${row.done ? ' done' : ''}${row.highlight ? ' urgent' : ''}`;

      const pip = document.createElement('span');
      pip.className = 'obj-pip';
      pip.textContent = row.done ? '◆' : '◇';

      const txt = document.createElement('span');
      txt.textContent = row.text;

      item.append(pip, txt);
      list.appendChild(item);
    }

    this.root.append(header, list);
  }

  dispose(): void {
    this.root.remove();
  }
}
