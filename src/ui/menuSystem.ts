import type { GameSettings, QualityPreset } from './settings';

export type MenuScreen =
  'none' | 'main' | 'pause' | 'settings' | 'howto' | 'custom' | 'death' | 'victory';

type GuideTab = 'goal' | 'controls' | 'power' | 'threats';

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
  private guideReturnScreen: 'main' | 'pause' = 'main';
  private activeGuideTab: GuideTab = 'goal';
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
        'Resume from your last saved night checkpoint.',
      );
      card.append(contBtn);
    }

    const startBtn = this.createButton(
      'Start Shift (Night 1)',
      this.continueNight !== null && this.continueNight > 1 ? 'secondary' : 'primary',
      () => {
        this.callbacks.onStartNewGame();
      },
      'New run with interactive on-screen tutorial hints.',
    );
    const howToBtn = this.createButton(
      'How to Play & Field Guide',
      'secondary',
      () => {
        this.guideReturnScreen = 'main';
        this.activeGuideTab = 'goal';
        this.showHowToPlay();
      },
      'Map, controls, power grid, menu options & threats.',
    );
    const customBtn = this.createButton(
      'Custom Shift (Seed & Night)',
      'secondary',
      () => {
        this.showCustomShift();
      },
      'Pick any Night (1–4) or share a seed with friends.',
    );
    const settingsBtn = this.createButton(
      'Settings & Accessibility',
      'secondary',
      () => {
        this.settingsReturnScreen = 'main';
        this.showSettings();
      },
      'Graphics, mouse sensitivity, volume, subtitles & safety.',
    );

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
      'HOW TO PLAY — FIELD GUIDE',
      'Core Rule: Threats freeze when lit and hunt in darkness.',
    );
    card.classList.add('wide');

    const tabs = document.createElement('div');
    tabs.className = 'guide-tabs';

    const tabDefs: readonly { id: GuideTab; label: string }[] = [
      { id: 'goal', label: 'Goal & Map' },
      { id: 'controls', label: 'Controls' },
      { id: 'power', label: 'Power & Options' },
      { id: 'threats', label: 'Threats & Nights' },
    ];

    for (const def of tabDefs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `guide-tab${this.activeGuideTab === def.id ? ' active' : ''}`;
      btn.textContent = def.label;
      btn.addEventListener('click', () => {
        this.activeGuideTab = def.id;
        this.showHowToPlay();
      });
      tabs.appendChild(btn);
    }

    const body = document.createElement('div');
    body.className = 'howto-body guide-panel';
    body.innerHTML = this.renderGuideTab(this.activeGuideTab);

    const actions = document.createElement('div');
    actions.className = 'guide-actions';

    if (this.guideReturnScreen === 'main') {
      actions.appendChild(
        this.createButton('Start Guided Night 1', 'primary', () => {
          this.callbacks.onStartNewGame();
        }),
      );
    }
    actions.appendChild(
      this.createButton(
        this.guideReturnScreen === 'pause' ? 'Back to Pause Menu' : 'Back to Main Menu',
        'secondary',
        () => {
          if (this.guideReturnScreen === 'pause') {
            this.showPause();
          } else {
            this.showMain();
          }
        },
      ),
    );

    card.append(tabs, body, actions);
    this.backdrop.appendChild(card);
  }

  private renderGuideTab(tab: GuideTab): string {
    switch (tab) {
      case 'goal':
        return `
          <div class="guide-highlight">
            <strong>Your Goal:</strong> Collect the <strong>Keycard(s)</strong> &amp; <strong>Power Fuses</strong>, install the fuses in the <strong>Generator Bay Breaker</strong>, then escape through the <strong>Research Lab North Exit</strong>.
          </div>
          <div class="guide-steps">
            <div><strong>1. First 5 Seconds:</strong> Safe grace period (no fuel or battery drain until you open a door or 5s pass).</div>
            <div><strong>2. Explore &amp; Loot:</strong> Check the Security Office, Main Corridor, and Storage Room for glowing <strong>Keycards</strong>, <strong>Fuses</strong>, and <strong>Batteries</strong> (+35%).</div>
            <div><strong>3. Restore Power:</strong> Bring fuses to the <strong>Main Breaker Panel</strong> in the Generator Bay and press <code>E</code>.</div>
            <div><strong>4. Escape:</strong> Unlock the <strong>Research Lab</strong> door with the Lab Keycard and press <code>E</code> on the north <strong>Exit Airlock</strong>.</div>
          </div>
          <div class="mini-map" aria-label="Facility room map">
            <div class="map-row">
              <div class="map-room lab"><strong>RESEARCH LAB</strong><span>North Exit Airlock<br/>(Lab Keycard)</span></div>
            </div>
            <div class="map-row mid">
              <div class="map-room storage"><strong>STORAGE</strong><span>Low duct [C]<br/>Loot &amp; crates</span></div>
              <div class="map-room corridor"><strong>MAIN CORRIDOR</strong><span>Central hub<br/>Wall switches</span></div>
              <div class="map-room generator"><strong>GENERATOR BAY</strong><span>Refuel (+30%)<br/>Main Breaker</span></div>
            </div>
            <div class="map-row">
              <div class="map-room security"><strong>SECURITY OFFICE (START)</strong><span>CCTV Terminal • Charging Dock • Wall Switch</span></div>
            </div>
          </div>
        `;
      case 'controls':
        return `
          <div class="control-grid">
            <div><code>WASD</code> / <code>Arrows</code></div><div>Move around the facility</div>
            <div><code>Shift</code></div><div>Sprint (faster, louder footsteps)</div>
            <div><code>C</code> / <code>Ctrl</code></div><div>Crouch (fit under low Storage ducts)</div>
            <div><code>Mouse</code></div><div>Click canvas to lock look (or drag to turn)</div>
            <div><code>E</code></div><div>Interact: Doors, Lights, Pickups, CCTV, Dock, Memos, Generator, Breaker, Exit</div>
            <div><code>Q</code></div><div>Power OFF the Security Terminal (saves 280W) while looking at it</div>
            <div><code>F</code></div><div>Toggle Flashlight — or IR Floodlight inside CCTV</div>
            <div><code>A</code> / <code>D</code> <em>(CCTV)</em></div><div>Cycle cameras: Corridor, Storage, Generator, Lab</div>
            <div><code>E</code> / <code>P</code> <em>(CCTV)</em></div><div>Exit the CCTV monitor</div>
            <div><code>M</code></div><div>Mute / unmute all audio</div>
            <div><code>P</code> / <code>Esc</code></div><div>Pause, Settings &amp; open this Field Guide</div>
            <div><code>R</code> / <code>Enter</code></div><div>Quick Retry (End screen) / Next Night (Victory)</div>
          </div>
          <p class="guide-note"><strong>Gamepad:</strong> Left stick move • Right stick look • <code>A</code> Interact • <code>X</code> Flashlight • <code>B</code> Crouch • <code>LB/L3</code> Sprint. <strong>Touch:</strong> Drag left side to move, right side to look, tap on-screen buttons.</p>
        `;
      case 'power':
        return `
          <p><strong>HUD Bars (Top-Right):</strong></p>
          <ul>
            <li><strong>Generator Fuel:</strong> Runs all rooms &amp; terminals. Hits <code>0%</code> = total <strong>Blackout</strong>. Refuel <code>+30%</code> at the Generator Bay.</li>
            <li><strong>Power Load (W):</strong> Active wattage vs capacity. Overloading auto-sheds lowest-priority devices first: <strong>Terminal (280W) / Charger (180W) → Room Lights (220W) → Closed Doors (60W)</strong>.</li>
            <li><strong>Flashlight:</strong> Freezes entities on contact; flickers below 20%. Recharge via <strong>Batteries (+35%)</strong> or the <strong>Charging Dock (+18%/s)</strong> on the east wall of Security Office.</li>
          </ul>
          <p><strong>Grid Events:</strong> <strong>Brownout</strong> drops capacity to 60% (8s). <strong>Power Surge</strong> raises draw by 1.35× (8s). Turn off unused lights (<code>E</code>) &amp; the terminal (<code>Q</code>) to stay under budget.</p>
          <p><strong>CCTV Tip:</strong> Press <code>E</code> on the powered Security Terminal to watch 4 cameras. Its <strong>IR Floodlight (<code>F</code>)</strong> freezes entities remotely!</p>
          <p><strong>Menu Options:</strong> <strong>Start Shift</strong> begins Night 1 with tutorial hints. <strong>Continue</strong> resumes your saved night. <strong>Custom Shift</strong> lets you pick Night 1–4 and share a <strong>Seed</strong> so friends play the exact same layout.</p>
        `;
      case 'threats':
        return `
          <div class="threat-list">
            <div class="threat-item">
              <strong>Stalker</strong> <span class="badge">Night 1+</span>
              <div>Hunts in darkness; red eyes turn pale blue when frozen. Hold your flashlight beam on it for <strong>~5.5s</strong> to force a retreat.</div>
            </div>
            <div class="threat-item">
              <strong>Lurker</strong> <span class="badge">Night 2+</span>
              <div>Ambushes fast from dark corners when you get close. Sweep unlit rooms with your flashlight before walking in; light forces retreat in <strong>3.0s</strong>.</div>
            </div>
            <div class="threat-item">
              <strong>Mimic</strong> <span class="badge">Night 3+</span>
              <div>Disguised as a crate. Moves <strong>only</strong> when out of your view <strong>and</strong> in darkness. Keep suspicious crates on screen as you back away.</div>
            </div>
            <div class="threat-item">
              <strong>Light-eater</strong> <span class="badge">Night 4</span>
              <div>Feeds on active room lights to drain fuel (<strong>2.4/s</strong>). Lure it away with your flashlight or lock it behind a closed door.</div>
            </div>
          </div>
          <div class="control-grid compact">
            <div><strong>Night 1</strong></div><div>2 Fuses • Lab Keycard • 1000W • Stalker</div>
            <div><strong>Night 2</strong></div><div>3 Fuses • Lab Keycard • 950W • +Lurker</div>
            <div><strong>Night 3</strong></div><div>3 Fuses • Lab + Gen Key • 900W • +Mimic</div>
            <div><strong>Night 4</strong></div><div>4 Fuses • Lab + Gen Key • 850W • +Light-eater</div>
          </div>
        `;
    }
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
      this.createButton(
        'How to Play & Field Guide',
        'secondary',
        () => {
          this.guideReturnScreen = 'pause';
          this.showHowToPlay();
        },
        'Check controls, room map, power rules, or threats.',
      ),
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
        'LOW disables film grain and lowers resolution scale for smoother FPS.',
      ),
    );

    // Sensitivity
    form.appendChild(
      this.createRangeRow(
        'Mouse Sensitivity',
        0.4,
        2.5,
        0.1,
        this.settings.sensitivity,
        (val) => {
          this.updateSettings({ sensitivity: val });
        },
        'Higher values turn the camera faster with smaller mouse movement.',
      ),
    );

    // Volume
    form.appendChild(
      this.createRangeRow(
        'Master Volume (%)',
        0,
        100,
        5,
        this.settings.volume,
        (val) => {
          this.updateSettings({ volume: val });
        },
        'Controls 3D footsteps, drones, switches & alerts. Press [M] to mute.',
      ),
    );

    // Subtitles
    form.appendChild(
      this.createCheckboxRow(
        'Audio Subtitles',
        this.settings.subtitles,
        (checked) => {
          this.updateSettings({ subtitles: checked });
        },
        'Shows text captions for footsteps, doors, freezes, outages & memos.',
      ),
    );

    // Reduced Motion
    form.appendChild(
      this.createCheckboxRow(
        'Reduced Motion',
        this.settings.reducedMotion,
        (checked) => {
          this.updateSettings({ reducedMotion: checked });
        },
        'Turns off walking head-bob and chromatic aberration distortion.',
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
        'Prevents rapid low-battery flashlight strobing and harsh dimming.',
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
    description?: string,
  ): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `menu-btn ${variant}${description ? ' with-desc' : ''}`;
    if (description) {
      const title = document.createElement('span');
      title.className = 'menu-btn-title';
      title.textContent = label;
      const desc = document.createElement('span');
      desc.className = 'menu-btn-desc';
      desc.textContent = description;
      btn.append(title, desc);
    } else {
      btn.textContent = label;
    }
    btn.addEventListener('click', onClick);
    return btn;
  }

  private createSelectRow(
    label: string,
    options: readonly string[],
    current: string,
    onChange: (value: string) => void,
    hint?: string,
  ): HTMLDivElement {
    const wrap = document.createElement('div');
    wrap.className = 'setting-group';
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
    wrap.appendChild(row);
    if (hint) {
      const desc = document.createElement('div');
      desc.className = 'setting-hint';
      desc.textContent = hint;
      wrap.appendChild(desc);
    }
    return wrap;
  }

  private createRangeRow(
    label: string,
    min: number,
    max: number,
    step: number,
    current: number,
    onChange: (value: number) => void,
    hint?: string,
  ): HTMLDivElement {
    const wrap = document.createElement('div');
    wrap.className = 'setting-group';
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
    wrap.appendChild(row);
    if (hint) {
      const desc = document.createElement('div');
      desc.className = 'setting-hint';
      desc.textContent = hint;
      wrap.appendChild(desc);
    }
    return wrap;
  }

  private createCheckboxRow(
    label: string,
    checked: boolean,
    onChange: (checked: boolean) => void,
    hint?: string,
  ): HTMLDivElement {
    const wrap = document.createElement('div');
    wrap.className = 'setting-group';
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
    wrap.appendChild(row);
    if (hint) {
      const desc = document.createElement('div');
      desc.className = 'setting-hint';
      desc.textContent = hint;
      wrap.appendChild(desc);
    }
    return wrap;
  }

  dispose(): void {
    this.backdrop.remove();
    this.tutorialBanner.remove();
  }
}
