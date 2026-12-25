import { downloadIncidentReportCard, type IncidentReportData } from './incidentCardExport';
import type { GameSettings, QualityPreset } from './settings';

export type MenuScreen =
  | 'none'
  | 'main'
  | 'pause'
  | 'settings'
  | 'howto'
  | 'custom'
  | 'memo'
  | 'death'
  | 'victory';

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
  onCloseMemo?: () => void;
}

const DEATH_HINTS: Record<string, string> = {
  stalker:
    'Hint: The Stalker hunts in darkness and investigates loud sprint/door noises. Hold light on it (~5.5s), use [RMB] Strobe Burst, or drop a [G] Flare to force a retreat.',
  lurker:
    'Hint: Lurkers ambush from dark corners and react to loud footsteps. Sweep dark rooms with light before stepping in, or crouch [C] silently past.',
  mimic:
    'Hint: Mimics disguise themselves as SUPPLY-04 crates and move only when unobserved AND unlit. Keep suspicious crates in sight while backing out.',
  blackout:
    'Hint: Refuel the Emergency Generator in the Generator Bay, shed unused lights, and save Emergency Flares [G] for blackout crossings.',
};

/**
 * Manages the Live-3D-Backdrop Main Menu, Pause, Settings, Field Guide, Incident Dossier Modal,
 * Custom Shift, Death/Retry (with entity counterplay hints), Victory, and Tutorial Banner.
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
  private bestGrades: Partial<Record<number, string>> = {};
  private readonly callbacks: MenuCallbacks;

  constructor(
    initialSettings: GameSettings,
    callbacks: MenuCallbacks,
    continueNight: number | null = null,
    bestGrades: Partial<Record<number, string>> = {},
  ) {
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;
    this.continueNight = continueNight;
    this.bestGrades = { ...bestGrades };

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
    this.backdrop.classList.remove('main-live-3d');
  }

  setContinueNight(night: number | null, bestGrades?: Partial<Record<number, string>>): void {
    this.continueNight = night;
    if (bestGrades) {
      this.bestGrades = { ...bestGrades };
    }
  }

  showMemo(title: string, body: string): void {
    this.currentScreen = 'memo';
    this.tutorialBanner.style.display = 'none';
    this.backdrop.classList.remove('main-live-3d');
    this.backdrop.style.display = 'flex';
    this.backdrop.innerHTML = '';

    const card = this.createCard(title, 'RECOVERED FACILITY INCIDENT DOSSIER // SUB-LEVEL 04');
    card.classList.add('dossier-card');

    const bodyBox = document.createElement('div');
    bodyBox.className = 'dossier-body';
    bodyBox.textContent = body;

    const closeBtn = this.createButton('Close Dossier [E / Esc]', 'primary', () => {
      this.callbacks.onCloseMemo?.();
    });

    card.append(bodyBox, closeBtn);
    this.backdrop.appendChild(card);
  }

  showMain(): void {
    this.currentScreen = 'main';
    this.tutorialBanner.style.display = 'none';
    this.backdrop.classList.add('main-live-3d');
    this.backdrop.style.display = 'flex';
    this.backdrop.innerHTML = '';

    const rail = document.createElement('div');
    rail.className = 'main-menu-rail';

    const eyebrow = document.createElement('div');
    eyebrow.className = 'menu-eyebrow';
    eyebrow.textContent = 'FACILITY SUB-LEVEL 04  //  EMERGENCY POWER GRID';

    const title = document.createElement('h1');
    title.className = 'hero-title';
    title.textContent = 'POWER CUT';

    const sub = document.createElement('p');
    sub.className = 'menu-subtitle';
    sub.textContent =
      'Threats freeze in light and hunt in darkness. Balance your facility power grid, outsmart adaptive stalkers, restore the breakers, and escape before dawn.';

    rail.append(eyebrow, title, sub);

    const gradeEntries = [1, 2, 3, 4]
      .filter((n) => this.bestGrades[n])
      .map((n) => `N${n}: ${this.bestGrades[n]}`);
    if (gradeEntries.length > 0) {
      const gradesBar = document.createElement('div');
      gradesBar.className = 'menu-grades-strip';
      gradesBar.textContent = `SHIFT RECORDS  •  ${gradeEntries.join('   ')}`;
      rail.appendChild(gradesBar);
    }

    const actions = document.createElement('div');
    actions.className = 'main-menu-actions';

    if (this.continueNight !== null && this.continueNight > 1) {
      actions.appendChild(
        this.createButton(
          `Continue Shift (Night ${this.continueNight})`,
          'primary',
          () => {
            this.callbacks.onContinueGame();
          },
          'Resume from your saved night checkpoint.',
        ),
      );
    }

    actions.append(
      this.createButton(
        'Start Shift (Night 1)',
        this.continueNight !== null && this.continueNight > 1 ? 'secondary' : 'primary',
        () => {
          this.callbacks.onStartNewGame();
        },
        'Begin guided Night 1 with live tactical objectives.',
      ),
      this.createButton(
        'How to Play & Field Guide',
        'secondary',
        () => {
          this.guideReturnScreen = 'main';
          this.activeGuideTab = 'goal';
          this.showHowToPlay();
        },
        'Map, controls, flares, lockers, power grid & entities.',
      ),
      this.createButton(
        'Custom Shift (Seed & Night)',
        'secondary',
        () => {
          this.showCustomShift();
        },
        'Select any Night (1–4) and shareable procedural seed.',
      ),
      this.createButton(
        'Settings & Accessibility',
        'secondary',
        () => {
          this.settingsReturnScreen = 'main';
          this.showSettings();
        },
        'Quality presets, sensitivity, audio, subtitles & photosensitivity safety.',
      ),
    );

    const footerTag = document.createElement('div');
    footerTag.className = 'menu-live-badge';
    footerTag.textContent = '● LIVE FEED: SECURITY SECTOR 01  •  60 HZ SIMULATION';

    rail.append(actions, footerTag);
    this.backdrop.appendChild(rail);
  }

  private showCustomShift(): void {
    this.currentScreen = 'custom';
    this.backdrop.classList.remove('main-live-3d');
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
    this.backdrop.classList.remove('main-live-3d');
    this.backdrop.style.display = 'flex';
    this.backdrop.innerHTML = '';

    const card = this.createCard(
      'HOW TO PLAY — FIELD GUIDE',
      'Core Rule: Threats freeze when lit, hunt in darkness, and track loud noises.',
    );
    card.classList.add('wide');

    const tabs = document.createElement('div');
    tabs.className = 'guide-tabs';

    const tabDefs: readonly { id: GuideTab; label: string }[] = [
      { id: 'goal', label: 'Goal & Map' },
      { id: 'controls', label: 'Controls' },
      { id: 'power', label: 'Power & Tools' },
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
            <div><strong>2. Explore &amp; Loot:</strong> Search for glowing <strong>Keycards</strong>, <strong>Fuses</strong>, and <strong>Batteries</strong> (+35%). Peek through the Security Observation Window before stepping out!</div>
            <div><strong>3. Stealth &amp; Tools:</strong> Sprinting &amp; door slams draw threats! Crouch (<code>C</code>), hide in <strong>Maintenance Lockers</strong> (<code>E</code>), throw <strong>Flares</strong> (<code>G</code>), or fire a <strong>Strobe Burst</strong> (<code>RMB</code>/<code>V</code>).</div>
            <div><strong>4. Restore &amp; Escape:</strong> Install fuses at the <strong>Generator Bay Breaker</strong> and escape through the <strong>Research Lab Airlock</strong>.</div>
          </div>
          <div class="mini-map" aria-label="Facility room map">
            <div class="map-row">
              <div class="map-room lab"><strong>RESEARCH LAB</strong><span>North Exit Airlock • Locker<br/>(Lab Keycard)</span></div>
            </div>
            <div class="map-row mid">
              <div class="map-room storage"><strong>STORAGE</strong><span>Low duct [C] • Locker<br/>Loot &amp; crates</span></div>
              <div class="map-room corridor"><strong>MAIN CORRIDOR</strong><span>Central hub • Locker<br/>Wall switches</span></div>
              <div class="map-room generator"><strong>GENERATOR BAY</strong><span>Refuel (+30%)<br/>Main Breaker</span></div>
            </div>
            <div class="map-row">
              <div class="map-room security"><strong>SECURITY OFFICE (START)</strong><span>CCTV Terminal • Observation Glass • Charging Dock</span></div>
            </div>
          </div>
        `;
      case 'controls':
        return `
          <div class="control-grid">
            <div><code>WASD</code> / <code>Arrows</code></div><div>Move around the facility</div>
            <div><code>Shift</code></div><div>Sprint (drains stamina, loud footsteps) / Hold breath in locker</div>
            <div><code>C</code> / <code>Ctrl</code></div><div>Crouch (silent movement &amp; fit under Storage duct)</div>
            <div><code>Mouse</code></div><div>Click canvas to lock look (or drag to turn)</div>
            <div><code>E</code></div><div>Tap: Open/Close, Pickups, Switches, Lockers, CCTV • <strong>Hold [E]</strong>: Slow silent door peek / Refuel / Install Fuse</div>
            <div><code>Tab</code></div><div>Raise 3D Wrist Blueprint Tablet (live room power &amp; motion blips)</div>
            <div><code>U</code></div><div>Hold UV Inspect mode (reveals hidden fluorescent survivor warnings on walls!)</div>
            <div><code>Q</code></div><div>Power OFF the Security Terminal (saves 280W) while looking at it</div>
            <div><code>F</code></div><div>Toggle Flashlight — or IR Floodlight inside CCTV</div>
            <div><code>Right-Click</code> / <code>V</code></div><div>Overclocked Strobe Burst (-15% battery, forces instant Stalker/Lurker retreat!)</div>
            <div><code>G</code></div><div>Throw Emergency Chemical Flare (12s crimson light freeze zone!)</div>
            <div><code>1-4</code> / <code>A-D</code> <em>(CCTV)</em></div><div>Switch cameras directly: Corridor, Storage, Generator, Lab</div>
            <div><code>M</code> / <code>P</code> / <code>Esc</code></div><div>Mute audio / Pause, Settings &amp; Field Guide</div>
          </div>
          <p class="guide-note"><strong>Gamepad:</strong> Left stick move • Right stick look • <code>A</code> Interact • <code>X</code> Flashlight • <code>B</code> Crouch • <code>LB/L3</code> Sprint. <strong>Touch:</strong> Drag left to move, right to look, tap buttons.</p>
        `;
      case 'power':
        return `
          <p><strong>HUD Telemetry (Top-Right):</strong></p>
          <ul>
            <li><strong>Biometric ECG:</strong> Accelerates and turns crimson as threats close in.</li>
            <li><strong>Generator Fuel:</strong> Runs all rooms &amp; terminals. Hits <code>0%</code> = total <strong>Blackout</strong>. Refuel <code>+30%</code> at the Generator Bay.</li>
            <li><strong>Power Load (W):</strong> Overloading sheds lowest-priority devices first: <strong>Terminal (280W) / Charger (180W) → Room Lights (220W) → Closed Doors (60W)</strong>.</li>
            <li><strong>Flashlight &amp; Strobe:</strong> Diegetic LED ring on your 3D flashlight shows charge. Fire <code>Right-Click / V</code> Strobe Burst (-15% battery) in emergencies to force an immediate retreat!</li>
            <li><strong>Emergency Flares (<code>G</code>):</strong> 3 chemical glow flares per shift. Bounces off walls and casts a 12s crimson safe-light zone that freezes entities even during blackouts!</li>
          </ul>
          <p><strong>Hiding Lockers:</strong> Press <code>E</code> on slatted steel Maintenance Lockers to hide from patrolling entities; hold <code>Shift</code> to steady your breathing.</p>
        `;
      case 'threats':
        return `
          <div class="threat-list">
            <div class="threat-item">
              <strong>Stalker</strong> <span class="badge">Night 1+</span>
              <div>Hunts in darkness and investigates sprint/door sounds; red eyes turn icy blue when frozen. Hold beam (~5.5s) or fire Strobe Burst to force retreat.</div>
            </div>
            <div class="threat-item">
              <strong>Lurker</strong> <span class="badge">Night 2+</span>
              <div>Biomechanical arachnid ambushing fast from dark corners. Sweep dark rooms with light before stepping in; light forces retreat in <strong>3.0s</strong>.</div>
            </div>
            <div class="threat-item">
              <strong>Mimic</strong> <span class="badge">Night 3+</span>
              <div>Indistinguishable from reinforced SUPPLY-04 crates. Hinges open and stalks <strong>only</strong> when unobserved <strong>and</strong> unlit.</div>
            </div>
            <div class="threat-item">
              <strong>Light-eater</strong> <span class="badge">Night 4</span>
              <div>Floating Tesla siphon arcing lightning into lit ceiling fixtures to drain fuel (<strong>2.4/s</strong>). Lure away with flashlight or seal behind closed doors.</div>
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
    this.backdrop.classList.remove('main-live-3d');
    this.backdrop.style.display = 'flex';
    this.backdrop.innerHTML = '';

    const card = this.createCard('SHIFT PAUSED', 'Click Resume to re-lock mouse and continue.');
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
        'Check controls, room map, flares, lockers & threats.',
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

  showDeath(
    killer: 'stalker' | 'lurker' | 'mimic' | 'blackout',
    report?: IncidentReportData,
  ): void {
    this.currentScreen = 'death';
    this.tutorialBanner.style.display = 'none';
    this.backdrop.classList.remove('main-live-3d');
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
    );
    if (report) {
      card.append(
        this.createButton(
          'Download Incident Report Card (PNG)',
          'secondary',
          () => {
            downloadIncidentReportCard(report);
          },
          'Save a stylized shift dossier image with seed & telemetry.',
        ),
      );
    }
    card.append(
      this.createButton('Main Menu', 'secondary', () => {
        this.callbacks.onQuitToMain();
      }),
    );
    this.backdrop.appendChild(card);
  }

  showVictory(
    nightNumber: number,
    isFinalNight: boolean,
    evalSummary?: string,
    report?: IncidentReportData,
  ): void {
    this.currentScreen = 'victory';
    this.tutorialBanner.style.display = 'none';
    this.backdrop.classList.remove('main-live-3d');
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
    if (report) {
      card.append(
        this.createButton(
          'Download Incident Report Card (PNG)',
          'secondary',
          () => {
            downloadIncidentReportCard(report);
          },
          'Save a stylized rank card with your shareable facility seed.',
        ),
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
    this.backdrop.classList.remove('main-live-3d');
    this.backdrop.style.display = 'flex';
    this.backdrop.innerHTML = '';

    const card = this.createCard('SETTINGS & ACCESSIBILITY', 'Changes apply immediately.');
    const form = document.createElement('div');
    form.className = 'settings-form';

    form.appendChild(
      this.createSelectRow(
        'Graphics Quality',
        ['low', 'medium', 'high'],
        this.settings.quality,
        (val) => {
          this.updateSettings({ quality: val as QualityPreset });
        },
        'HIGH enables HDR bloom, dual-room shadows & 1024px flashlight shadows. LOW optimizes for older GPUs.',
      ),
    );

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
        'Controls 3D reverb footsteps, drones, occlusion & horror stingers. Press [M] to mute.',
      ),
    );

    form.appendChild(
      this.createCheckboxRow(
        'Audio Subtitles',
        this.settings.subtitles,
        (checked) => {
          this.updateSettings({ subtitles: checked });
        },
        'Shows text captions for footsteps, doors, freezes, outages & flares.',
      ),
    );

    form.appendChild(
      this.createCheckboxRow(
        'Reduced Motion',
        this.settings.reducedMotion,
        (checked) => {
          this.updateSettings({ reducedMotion: checked });
        },
        'Turns off head-bob, viewmodel sway, catch camera shake & chromatic aberration.',
      ),
    );

    form.appendChild(
      this.createCheckboxRow(
        'Flicker Reduction (Photosensitivity Safe)',
        this.settings.flickerReduction,
        (checked) => {
          this.updateSettings({ flickerReduction: checked });
        },
        'Replaces rapid strobing & harsh flashes with smooth dimming.',
      ),
    );

    form.appendChild(
      this.createCheckboxRow(
        'Zero-HUD Immersion Mode (Hardcore)',
        Boolean(this.settings.immersiveHud),
        (checked) => {
          this.updateSettings({ immersiveHud: checked });
        },
        'Hides screen-space HUD bars — survive using your flashlight LED ring, 3D desk CRT & [Tab] Wrist Tablet!',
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
