import type { GameSettings, QualityPreset } from './settings';

export type MenuScreen =
  'none' | 'main' | 'pause' | 'settings' | 'howto' | 'custom' | 'death' | 'victory';

export interface MenuCallbacks {
  onStartNewGame: () => void;
  onContinueGame: () => void;
  onStartCustomShift: (nightNumber: number, seed: string) => void;
  onResume: () => void;
  onRestartNight: () => void;
  onNextNight: () => void;
  onQuitToMain: () => void;
  onSettingsChange: (next: GameSettings) => void;
}

const DEATH_HINTS: Record<string, string> = {
  stalker:
    'Hint: The Stalker hunts in darkness and freezes in light. Hold your flashlight on it for 5.5s to force a retreat.',
  lurker:
    'Hint: Lurkers ambush from dark corners. Sweep unlit rooms with your flashlight before entering.',
  mimic:
    'Hint: Mimics look like crates and move only when unobserved AND unlit. Keep them in your field of view.',
  blackout:
    'Hint: Refuel the Emergency Generator in the Generator Bay and shed unused lights to avoid total blackout.',
};

/**
 * Manages Main Menu, Pause, Settings, Death/Retry (with hints), Victory, and Tutorial Banner.
 */
export class MenuSystem {
  private readonly backdrop: HTMLDivElement;
  private readonly tutorialBanner: HTMLDivElement;
  private currentScreen: MenuScreen = 'main';
  private settingsReturnScreen: 'main' | 'pause' = 'main';
  private settings: GameSettings;
  private continueNight: number | null = null;
  private readonly callbacks: MenuCallbacks;

  constructor(
    initialSettings: GameSettings,
    callbacks: MenuCallbacks,
    continueNight: number | null = null,
  ) {
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;
    this.continueNight = continueNight;

    this.backdrop = document.createElement('div');
    this.backdrop.className = 'menu-backdrop';
    document.body.appendChild(this.backdrop);

    this.tutorialBanner = document.createElement('div');
    this.tutorialBanner.className = 'tutorial-banner';
    this.tutorialBanner.style.display = 'none';
    document.body.appendChild(this.tutorialBanner);

    this.showMain();
  }

  get screen(): MenuScreen {
    return this.currentScreen;
  }

  isBlockingGameplay(): boolean {
    return this.currentScreen !== 'none';
  }

  setTutorialPrompt(text: string | null): void {
    if (!text || this.currentScreen !== 'none') {
      this.tutorialBanner.style.display = 'none';
    } else {
      this.tutorialBanner.textContent = text;
      this.tutorialBanner.style.display = 'block';
    }
  }

  showNone(): void {
    this.currentScreen = 'none';
    this.backdrop.style.display = 'none';
  }

  setContinueNight(night: number | null): void {
    this.continueNight = night;
  }

  showMain(): void {
    this.currentScreen = 'main';
    this.tutorialBanner.style.display = 'none';
    this.backdrop.style.display = 'flex';
    this.backdrop.innerHTML = '';

    const card = this.createCard(
      'POWER CUT',
      'Threats freeze in light and hunt in darkness. Balance your power grid, restore the breakers, and escape before dawn.',
    );

    if (this.continueNight !== null && this.continueNight > 1) {
      const contBtn = this.createButton(
        `Continue Shift (Night ${this.continueNight})`,
        'primary',
        () => {
          this.callbacks.onContinueGame();
        },
      );
      card.append(contBtn);
    }

    const startBtn = this.createButton(
      'Start Shift (Night 1)',
      this.continueNight !== null && this.continueNight > 1 ? 'secondary' : 'primary',
      () => {
        this.callbacks.onStartNewGame();
      },
    );
    const howToBtn = this.createButton('How to Play', 'secondary', () => {
      this.showHowToPlay();
    });
    const customBtn = this.createButton('Custom Shift (Seed & Night)', 'secondary', () => {
      this.showCustomShift();
    });
    const settingsBtn = this.createButton('Settings & Accessibility', 'secondary', () => {
      this.settingsReturnScreen = 'main';
      this.showSettings();
    });

    card.append(startBtn, howToBtn, customBtn, settingsBtn);
    this.backdrop.appendChild(card);
  }

  private showCustomShift(): void {
    this.currentScreen = 'custom';
    this.backdrop.style.display = 'flex';
    this.backdrop.innerHTML = '';

    const card = this.createCard(
      'CUSTOM SHIFT',
      'Pick any Night difficulty and shareable Seed for procedural item & entity placement.',
    );

    const form = document.createElement('div');
    form.className = 'settings-form';

    let selectedNight = 1;
    let seedValue = 'power-cut-shift';

    form.appendChild(
      this.createSelectRow('Night Difficulty', ['1', '2', '3', '4'], '1', (val) => {
        selectedNight = Number(val) || 1;
      }),
    );

    const seedRow = document.createElement('label');
    seedRow.className = 'setting-row';
    const seedSpan = document.createElement('span');
    seedSpan.textContent = 'Facility Seed';
    const seedInput = document.createElement('input');
    seedInput.type = 'text';
    seedInput.value = seedValue;
    seedInput.className = 'text-input';
    seedInput.addEventListener('input', () => {
      seedValue = seedInput.value.trim() || 'power-cut-shift';
    });
    seedRow.append(seedSpan, seedInput);
    form.appendChild(seedRow);

    const launchBtn = this.createButton('Launch Custom Shift', 'primary', () => {
      this.callbacks.onStartCustomShift(selectedNight, seedValue);
    });
    const backBtn = this.createButton('Back', 'secondary', () => {
      this.showMain();
    });

    card.append(form, launchBtn, backBtn);
    this.backdrop.appendChild(card);
  }

  private showHowToPlay(): void {
    this.currentScreen = 'howto';
    this.backdrop.style.display = 'flex';
    this.backdrop.innerHTML = '';

    const card = this.createCard(
      'HOW TO PLAY — NIGHT SHIFT MANUAL',
      'Core Rule: Threats freeze in light and hunt in darkness.',
    );
    card.classList.add('wide');

    const guide = document.createElement('div');
    guide.className = 'howto-body';
    guide.innerHTML = `
      <p><strong>1. Objective:</strong> Find the <strong>Lab Keycard</strong> and <strong>Power Fuses</strong>, install the fuses in the <strong>Generator Bay Main Breaker</strong>, then escape through the <strong>Research Lab North Exit</strong>.</p>
      <p><strong>2. Power Budget:</strong> Room lights, closed doors, and the Security Terminal share one generator. Turn off unused rooms (<code>E</code> on wall switches) to save fuel and avoid a blackout.</p>
      <p><strong>3. Controls:</strong> <code>WASD</code> Move • <code>Shift</code> Sprint • <code>C</code> Crouch • <code>F</code> Flashlight • <code>E</code> Interact • <code>P</code>/<code>Esc</code> Pause</p>
      <p><strong>4. Threats:</strong></p>
      <ul>
        <li><strong>Stalker:</strong> Hunts in darkness, freezes in light (hold beam 5.5s to force retreat).</li>
        <li><strong>Lurker:</strong> Ambushes from dark corners—sweep rooms with your flashlight first.</li>
        <li><strong>Mimic:</strong> Disguised as a crate—moves only when unseen AND unlit.</li>
        <li><strong>Light-eater:</strong> Drains fuel from active lights—lure with flashlight or lock behind doors.</li>
      </ul>
    `;

    const backBtn = this.createButton('Back to Main Menu', 'secondary', () => {
      this.showMain();
    });

    card.append(guide, backBtn);
    this.backdrop.appendChild(card);
  }

  showPause(): void {
    this.currentScreen = 'pause';
    this.tutorialBanner.style.display = 'none';
    this.backdrop.style.display = 'flex';
    this.backdrop.innerHTML = '';

    const card = this.createCard('PAUSED', 'Click Resume to re-lock mouse and continue.');
    card.append(
      this.createButton('Resume', 'primary', () => {
        this.callbacks.onResume();
      }),
      this.createButton('Settings & Accessibility', 'secondary', () => {
        this.settingsReturnScreen = 'pause';
        this.showSettings();
      }),
      this.createButton('Restart Night', 'secondary', () => {
        this.callbacks.onRestartNight();
      }),
      this.createButton('Quit to Main Menu', 'secondary', () => {
        this.callbacks.onQuitToMain();
      }),
    );
    this.backdrop.appendChild(card);
  }

  showDeath(killer: 'stalker' | 'lurker' | 'mimic' | 'blackout'): void {
    this.currentScreen = 'death';
    this.tutorialBanner.style.display = 'none';
    this.backdrop.style.display = 'flex';
    this.backdrop.innerHTML = '';

    const titleMap: Record<string, string> = {
      stalker: 'CAUGHT BY THE STALKER',
      lurker: 'AMBUSHED BY A LURKER',
      mimic: 'OVERRUN BY A MIMIC',
      blackout: 'CONSUMED IN THE DARK',
    };
    const card = this.createCard(
      titleMap[killer] ?? 'CAUGHT IN THE DARK',
      DEATH_HINTS[killer] ?? DEATH_HINTS['stalker'] ?? '',
    );
    card.classList.add('danger');

    card.append(
      this.createButton('Retry Night [R]', 'primary', () => {
        this.callbacks.onRestartNight();
      }),
      this.createButton('Main Menu', 'secondary', () => {
        this.callbacks.onQuitToMain();
      }),
    );
    this.backdrop.appendChild(card);
  }

  showVictory(nightNumber: number, isFinalNight: boolean, evalSummary?: string): void {
    this.currentScreen = 'victory';
    this.tutorialBanner.style.display = 'none';
    this.backdrop.style.display = 'flex';
    this.backdrop.innerHTML = '';

    const baseText = isFinalNight
      ? 'You survived all 4 nights and restored the facility grid!'
      : 'Breaker restored and airlock reached. Prepare for the next shift.';
    const subtitle = evalSummary ? `${evalSummary}\n\n${baseText}` : baseText;

    const card = this.createCard(`NIGHT ${nightNumber} SURVIVED`, subtitle);
    card.classList.add('success');

    if (!isFinalNight) {
      card.append(
        this.createButton(`Proceed to Night ${nightNumber + 1} [Enter]`, 'primary', () => {
          this.callbacks.onNextNight();
        }),
      );
    }
    card.append(
      this.createButton('Replay Night [R]', 'secondary', () => {
        this.callbacks.onRestartNight();
      }),
      this.createButton('Main Menu', 'secondary', () => {
        this.callbacks.onQuitToMain();
      }),
    );
    this.backdrop.appendChild(card);
  }

  private showSettings(): void {
    this.currentScreen = 'settings';
    this.backdrop.style.display = 'flex';
    this.backdrop.innerHTML = '';

    const card = this.createCard('SETTINGS & ACCESSIBILITY', 'Changes apply immediately.');
    const form = document.createElement('div');
    form.className = 'settings-form';

    // Quality preset
    form.appendChild(
      this.createSelectRow(
        'Graphics Quality',
        ['low', 'medium', 'high'],
        this.settings.quality,
        (val) => {
          this.updateSettings({ quality: val as QualityPreset });
        },
      ),
    );

    // Sensitivity
    form.appendChild(
      this.createRangeRow('Mouse Sensitivity', 0.4, 2.5, 0.1, this.settings.sensitivity, (val) => {
        this.updateSettings({ sensitivity: val });
      }),
    );

    // Volume
    form.appendChild(
      this.createRangeRow('Master Volume (%)', 0, 100, 5, this.settings.volume, (val) => {
        this.updateSettings({ volume: val });
      }),
    );

    // Subtitles
    form.appendChild(
      this.createCheckboxRow('Audio Subtitles', this.settings.subtitles, (checked) => {
        this.updateSettings({ subtitles: checked });
      }),
    );

    // Reduced Motion
    form.appendChild(
      this.createCheckboxRow(
        'Reduced Motion (No Head Bob / Chromatic Aberration)',
        this.settings.reducedMotion,
        (checked) => {
          this.updateSettings({ reducedMotion: checked });
        },
      ),
    );

    // Flicker Reduction
    form.appendChild(
      this.createCheckboxRow(
        'Flicker Reduction (Photosensitivity Safe)',
        this.settings.flickerReduction,
        (checked) => {
          this.updateSettings({ flickerReduction: checked });
        },
      ),
    );

    const backBtn = this.createButton('Back', 'secondary', () => {
      if (this.settingsReturnScreen === 'pause') {
        this.showPause();
      } else {
        this.showMain();
      }
    });

    card.append(form, backBtn);
    this.backdrop.appendChild(card);
  }

  private updateSettings(patch: Partial<GameSettings>): void {
    this.settings = { ...this.settings, ...patch };
    this.callbacks.onSettingsChange(this.settings);
  }

  private createCard(title: string, subtitle: string): HTMLDivElement {
    const card = document.createElement('div');
    card.className = 'menu-card';
    const h = document.createElement('h1');
    h.textContent = title;
    const p = document.createElement('p');
    p.className = 'menu-subtitle';
    p.textContent = subtitle;
    card.append(h, p);
    return card;
  }

  private createButton(
    label: string,
    variant: 'primary' | 'secondary',
    onClick: () => void,
  ): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `menu-btn ${variant}`;
    btn.textContent = label;
    btn.addEventListener('click', onClick);
    return btn;
  }

  private createSelectRow(
    label: string,
    options: readonly string[],
    current: string,
    onChange: (value: string) => void,
  ): HTMLLabelElement {
    const row = document.createElement('label');
    row.className = 'setting-row';
    const span = document.createElement('span');
    span.textContent = label;
    const select = document.createElement('select');
    for (const opt of options) {
      const o = document.createElement('option');
      o.value = opt;
      o.textContent = opt.toUpperCase();
      if (opt === current) o.selected = true;
      select.appendChild(o);
    }
    select.addEventListener('change', () => {
      onChange(select.value);
    });
    row.append(span, select);
    return row;
  }

  private createRangeRow(
    label: string,
    min: number,
    max: number,
    step: number,
    current: number,
    onChange: (value: number) => void,
  ): HTMLLabelElement {
    const row = document.createElement('label');
    row.className = 'setting-row';
    const span = document.createElement('span');
    span.textContent = `${label}: ${current}`;
    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(current);
    input.addEventListener('input', () => {
      const num = Number(input.value);
      span.textContent = `${label}: ${num}`;
      onChange(num);
    });
    row.append(span, input);
    return row;
  }

  private createCheckboxRow(
    label: string,
    checked: boolean,
    onChange: (checked: boolean) => void,
  ): HTMLLabelElement {
    const row = document.createElement('label');
    row.className = 'setting-row checkbox';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = checked;
    input.addEventListener('change', () => {
      onChange(input.checked);
    });
    const span = document.createElement('span');
    span.textContent = label;
    row.append(input, span);
    return row;
  }

  dispose(): void {
    this.backdrop.remove();
    this.tutorialBanner.remove();
  }
}
