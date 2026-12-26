import {
  buildChallengeShareUrl,
  downloadIncidentReportCard,
  type IncidentReportData,
} from './incidentCardExport';
import type { MicCaptureState } from '../audio/micDetector';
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
  onToggleMicMode?: (enable: boolean) => void;
  onDownloadDeathClip?: () => void;
  onCloseMemo?: () => void;
  onUiHover?: () => void;
  onUiConfirm?: () => void;
}

const DEATH_HINTS: Record<string, string> = {
  stalker:
    'The Stalker hunts in darkness and investigates loud sprint or door noises. Hold direct light (~5.5s), discharge a Strobe Burst [RMB], or drop a Chemical Flare [G] to force retreat.',
  lurker:
    'Lurkers cling inverted to dark overhead pipes before dropping down. Sweep ceilings and unlit corners before stepping in, or crouch silently past.',
  mimic:
    'Mimics disguise themselves as SUPPLY-04 crates and move only when unlit and outside your field of view. Keep suspect crates in sight as you back away.',
  blackout:
    'Refuel the Emergency Generator in the Generator Bay, shed unused room lights, and reserve Emergency Flares [G] for blackout crossings.',
};

/**
 * Frameless studio-grade survival horror menu & dossier system:
 * - Full-bleed live 3D Main Menu with stark typographic list & dynamic bottom caption
 * - Frameless Pause screen, dramatic Death screen, stamped-seal Victory screen
 * - Archival microfiche Incident Dossier modal & custom hardware Settings controls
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
  private micStatus: MicCaptureState = 'off';
  private deathClipButton: HTMLButtonElement | null = null;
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
      this.tutorialBanner.style.display = 'flex';
    }
  }

  showNone(): void {
    this.currentScreen = 'none';
    this.backdrop.style.display = 'none';
    this.backdrop.className = 'menu-backdrop';
  }

  setContinueNight(night: number | null, bestGrades?: Partial<Record<number, string>>): void {
    this.continueNight = night;
    if (bestGrades) {
      this.bestGrades = { ...bestGrades };
    }
  }

  setMicStatus(status: MicCaptureState, micEnabled: boolean): void {
    this.micStatus = status;
    this.settings = { ...this.settings, micEnabled };
    if (this.currentScreen === 'main') {
      this.showMain();
    }
  }

  setDeathClipReady(ready: boolean): void {
    if (!this.deathClipButton) return;
    this.deathClipButton.style.display = ready ? 'inline-flex' : 'none';
  }

  showMemo(title: string, body: string): void {
    this.currentScreen = 'memo';
    this.tutorialBanner.style.display = 'none';
    this.backdrop.className = 'menu-backdrop modal-scrim';
    this.backdrop.style.display = 'flex';
    this.backdrop.innerHTML = '';

    const doc = document.createElement('div');
    doc.className = 'dossier-sheet';

    const stamp = document.createElement('div');
    stamp.className = 'dossier-stamp';
    stamp.innerHTML = '<span>CONFIDENTIAL // ARCHIVE LOG</span><span>SUB-LEVEL 04</span>';

    const h = document.createElement('h2');
    h.className = 'dossier-title';
    h.textContent = title.toUpperCase();

    const rule = document.createElement('div');
    rule.className = 'hairline-rule';

    const bodyEl = document.createElement('p');
    bodyEl.className = 'dossier-body';
    bodyEl.textContent = body;

    const actions = document.createElement('div');
    actions.className = 'sheet-actions';
    actions.appendChild(
      this.createActionButton('CLOSE ARCHIVE  [E / ESC]', 'primary', () => {
        this.callbacks.onCloseMemo?.();
      }),
    );

    doc.append(stamp, h, rule, bodyEl, actions);
    this.backdrop.appendChild(doc);
  }

  showMain(): void {
    this.currentScreen = 'main';
    this.tutorialBanner.style.display = 'none';
    this.backdrop.className = 'menu-backdrop main-live-3d';
    this.backdrop.style.display = 'flex';
    this.backdrop.innerHTML = '';

    const stage = document.createElement('div');
    stage.className = 'title-stage';

    const topStamp = document.createElement('div');
    topStamp.className = 'title-eyebrow';
    topStamp.textContent = 'SUB-LEVEL 04  //  EMERGENCY POWER PROTOCOL';

    const title = document.createElement('h1');
    title.className = 'hero-title';
    title.textContent = 'POWER CUT';

    const tagline = document.createElement('p');
    tagline.className = 'title-tagline';
    tagline.textContent = 'THREATS FREEZE IN LIGHT. DARKNESS HUNTS.';

    const divider = document.createElement('div');
    divider.className = 'title-rule';

    const nav = document.createElement('nav');
    nav.className = 'title-nav';
    nav.setAttribute('aria-label', 'Main Menu');

    const hoverCaption = document.createElement('div');
    hoverCaption.className = 'title-hover-caption';
    hoverCaption.textContent = 'Begin guided Night 1 shift inside Security Sector 01.';

    const addNav = (
      label: string,
      caption: string,
      onClick: () => void,
      emphasized = false,
    ): void => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `nav-item${emphasized ? ' emphasized' : ''}`;
      btn.textContent = label;
      btn.addEventListener('mouseenter', () => {
        hoverCaption.textContent = caption;
        this.callbacks.onUiHover?.();
      });
      btn.addEventListener('focus', () => {
        hoverCaption.textContent = caption;
      });
      btn.addEventListener('click', () => {
        this.callbacks.onUiConfirm?.();
        onClick();
      });
      nav.appendChild(btn);
    };

    const hasContinue = this.continueNight !== null && this.continueNight > 1;
    if (hasContinue) {
      addNav(
        `CONTINUE SHIFT  //  NIGHT 0${this.continueNight}`,
        'Resume from your last saved night shift checkpoint.',
        () => {
          this.callbacks.onContinueGame();
        },
        true,
      );
    }

    addNav(
      'START SHIFT  //  NIGHT 01',
      'Begin a new shift with interactive Night 1 onboarding.',
      () => {
        this.callbacks.onStartNewGame();
      },
      !hasContinue,
    );
    addNav(
      'FIELD ARCHIVE',
      'Facility blueprint, controls, power protocol, tools, and entity dossiers.',
      () => {
        this.guideReturnScreen = 'main';
        this.activeGuideTab = 'goal';
        this.showHowToPlay();
      },
    );
    addNav(
      'CUSTOM SHIFT',
      'Configure any Night (1–4) and shareable procedural seed.',
      () => {
        this.showCustomShift();
      },
    );
    addNav(
      'SYSTEM OPTIONS',
      'Bodycam optics, real mic mode, graphics quality, audio & accessibility.',
      () => {
        this.settingsReturnScreen = 'main';
        this.showSettings();
      },
    );

    const micActive = this.micStatus === 'active';
    const micToggle = document.createElement('button');
    micToggle.type = 'button';
    micToggle.className = `mic-mode-toggle${micActive ? ' active' : ''}`;
    const micText =
      this.micStatus === 'active'
        ? 'REAL MIC MODE: LIVE  //  IT HEARS YOU BREATHE'
        : this.micStatus === 'requesting'
          ? 'REAL MIC MODE: REQUESTING PERMISSION...'
          : this.micStatus === 'denied'
            ? 'REAL MIC MODE: BLOCKED BY BROWSER (CLICK TO RETRY)'
            : 'REAL MIC MODE: OFF  //  CLICK TO LET IT HEAR YOUR VOICE';
    micToggle.innerHTML = `<i class="mic-mode-dot"></i><span>${micText}</span>`;
    micToggle.addEventListener('mouseenter', () => {
      hoverCaption.textContent =
        'Optional: uses your real microphone—gasping or screaming draws the Stalker directly to your position.';
      this.callbacks.onUiHover?.();
    });
    micToggle.addEventListener('click', () => {
      this.callbacks.onUiConfirm?.();
      this.callbacks.onToggleMicMode?.(!micActive);
    });

    const bottomMeta = document.createElement('div');
    bottomMeta.className = 'title-bottom-meta';

    const gradeEntries = [1, 2, 3, 4]
      .filter((n) => this.bestGrades[n])
      .map((n) => `<span>N0${n} <b>${this.bestGrades[n]}</b></span>`)
      .join('');

    const feedLine = document.createElement('div');
    feedLine.className = 'title-feed-stamp';
    feedLine.innerHTML =
      `<i class="live-dot"></i><span>LIVE FEED // SEC-01</span>` +
      (gradeEntries ? `<span class="meta-sep">|</span><span class="grade-tags">${gradeEntries}</span>` : '');

    bottomMeta.append(hoverCaption, feedLine);
    stage.append(topStamp, title, tagline, divider, nav, micToggle, bottomMeta);
    this.backdrop.appendChild(stage);
  }

  private showCustomShift(): void {
    this.currentScreen = 'custom';
    this.backdrop.className = 'menu-backdrop modal-scrim';
    this.backdrop.style.display = 'flex';
    this.backdrop.innerHTML = '';

    const panel = this.createArchitecturalPanel(
      'CUSTOM SHIFT PARAMETERS',
      'Select Night difficulty and procedural seed for shared shift runs.',
    );

    const form = document.createElement('div');
    form.className = 'settings-form';

    let selectedNight = 1;
    let seedValue = 'power-cut-shift';

    form.appendChild(
      this.createSegmentedRow('NIGHT DIFFICULTY', ['1', '2', '3', '4'], '1', (val) => {
        selectedNight = Number(val) || 1;
      }),
    );

    const seedGroup = document.createElement('div');
    seedGroup.className = 'setting-group';
    const seedRow = document.createElement('label');
    seedRow.className = 'setting-row';
    const seedSpan = document.createElement('span');
    seedSpan.textContent = 'FACILITY SEED';
    const seedInput = document.createElement('input');
    seedInput.type = 'text';
    seedInput.value = seedValue;
    seedInput.className = 'text-input';
    seedInput.addEventListener('input', () => {
      seedValue = seedInput.value.trim() || 'power-cut-shift';
    });
    seedRow.append(seedSpan, seedInput);
    seedGroup.appendChild(seedRow);
    form.appendChild(seedGroup);

    const actions = document.createElement('div');
    actions.className = 'sheet-actions';
    actions.append(
      this.createActionButton('DEPLOY SHIFT', 'primary', () => {
        this.callbacks.onStartCustomShift(selectedNight, seedValue);
      }),
      this.createActionButton('BACK', 'secondary', () => {
        this.showMain();
      }),
    );

    panel.append(form, actions);
    this.backdrop.appendChild(panel);
  }

  private showHowToPlay(): void {
    this.currentScreen = 'howto';
    this.backdrop.className = 'menu-backdrop modal-scrim';
    this.backdrop.style.display = 'flex';
    this.backdrop.innerHTML = '';

    const panel = this.createArchitecturalPanel(
      'FIELD ARCHIVE  //  SUB-LEVEL 04',
      'Standard operating procedures, tactical hardware, and containment dossiers.',
      true,
    );

    const tabs = document.createElement('div');
    tabs.className = 'guide-tabs';

    const tabDefs: readonly { id: GuideTab; label: string }[] = [
      { id: 'goal', label: '01  DIRECTIVE' },
      { id: 'controls', label: '02  CONTROLS' },
      { id: 'power', label: '03  GRID & GEAR' },
      { id: 'threats', label: '04  ENTITIES' },
    ];

    for (const def of tabDefs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `guide-tab${this.activeGuideTab === def.id ? ' active' : ''}`;
      btn.textContent = def.label;
      btn.addEventListener('mouseenter', () => {
        this.callbacks.onUiHover?.();
      });
      btn.addEventListener('click', () => {
        this.callbacks.onUiConfirm?.();
        this.activeGuideTab = def.id;
        this.showHowToPlay();
      });
      tabs.appendChild(btn);
    }

    const body = document.createElement('div');
    body.className = 'howto-body guide-panel';
    body.innerHTML = this.renderGuideTab(this.activeGuideTab);

    const actions = document.createElement('div');
    actions.className = 'sheet-actions';

    if (this.guideReturnScreen === 'main') {
      actions.appendChild(
        this.createActionButton('DEPLOY NIGHT 01', 'primary', () => {
          this.callbacks.onStartNewGame();
        }),
      );
    }
    actions.appendChild(
      this.createActionButton(
        this.guideReturnScreen === 'pause' ? 'RETURN TO PAUSE' : 'RETURN TO TITLE',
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

    panel.append(tabs, body, actions);
    this.backdrop.appendChild(panel);
  }

  private renderGuideTab(tab: GuideTab): string {
    switch (tab) {
      case 'goal':
        return `
          <div class="guide-highlight">
            <strong>PRIMARY DIRECTIVE:</strong> Recover <strong>Keycard(s)</strong> &amp; <strong>Power Fuses</strong>, install all fuses in the <strong>Generator Bay Breaker</strong>, and escape through the <strong>Research Lab North Airlock</strong>.
          </div>
          <div class="guide-steps">
            <div><strong>01 · GRACE WINDOW:</strong> First 5 seconds burn zero fuel/battery until you open a bulkhead door.</div>
            <div><strong>02 · RECONNAISSANCE:</strong> Check the Security Observation Window, 4-Cam CCTV, and <code>Tab</code> Wrist Blueprint before crossing dark wings.</div>
            <div><strong>03 · STEALTH &amp; TOOLS:</strong> Sprinting &amp; slammed bulkheads draw Stalkers. Hold <code>E</code> to crack doors silently, crouch <code>C</code>, hide in Lockers, drop <code>G</code> Flares, or fire <code>RMB</code> Strobe.</div>
            <div><strong>04 · RESTORE &amp; EXTRACT:</strong> Hold <code>E</code> at the Generator Bay Breaker to seat fuses, then sprint to the Research Lab Exit.</div>
          </div>
          <div class="mini-map" aria-label="Facility room map">
            <div class="map-row">
              <div class="map-room lab"><strong>RESEARCH LAB</strong><span>North Exit Airlock · Locker · Keycard</span></div>
            </div>
            <div class="map-row mid">
              <div class="map-room storage"><strong>STORAGE</strong><span>Low duct [C] · Locker</span></div>
              <div class="map-room corridor"><strong>MAIN CORRIDOR</strong><span>Central hub · Locker</span></div>
              <div class="map-room generator"><strong>GENERATOR BAY</strong><span>Refuel · Main Breaker</span></div>
            </div>
            <div class="map-row">
              <div class="map-room security"><strong>SECURITY OFFICE (START)</strong><span>CCTV Terminal · Observation Glass · Charging Dock</span></div>
            </div>
          </div>
        `;
      case 'controls':
        return `
          <div class="control-grid">
            <div><code>WASD</code> / <code>ARROWS</code></div><div>Move across facility sectors</div>
            <div><code>SHIFT</code></div><div>Sprint (loud footsteps, drains stamina) · Hold breath inside Locker</div>
            <div><code>C</code> / <code>CTRL</code></div><div>Crouch (silent stealth &amp; pass under low Storage duct)</div>
            <div><code>E</code> <em>(TAP / HOLD)</em></div><div>Tap: Interact / Open · Hold: Silent door peek (0.34s) or Refuel / Fuse (1.6s)</div>
            <div><code>Q</code></div><div>Standby Security Terminal (-280W) while facing desk CRT</div>
            <div><code>F</code></div><div>Toggle Flashlight · Toggle CCTV IR Floodlight</div>
            <div><code>RMB</code> / <code>V</code></div><div>Overclocked Strobe Burst (-15% battery, forces instant Stalker/Lurker retreat)</div>
            <div><code>G</code></div><div>Throw Emergency Chemical Flare (12s crimson freeze zone)</div>
            <div><code>TAB</code></div><div>Raise 3D Wrist Blueprint Tablet (live room power &amp; acoustic blips)</div>
            <div><code>U</code> <em>(HOLD)</em></div><div>UV Inspect mode (reveals hidden fluorescent wall warnings)</div>
            <div><code>1–4</code> / <code>A D</code></div><div>Switch live security feeds inside CCTV monitor</div>
            <div><code>M</code> / <code>P</code> / <code>ESC</code></div><div>Mute audio · Suspend shift &amp; access System Options</div>
          </div>
          <p class="guide-note">Gamepad (standard twin-stick) and Touch dual-zone controls are supported automatically.</p>
        `;
      case 'power':
        return `
          <ul>
            <li><strong>GRID FUEL:</strong> Sustains all overhead fixtures, terminal, and door seals. Hits <code>0%</code> = Total Blackout. Hold <code>E</code> at Generator Bay to refuel (+30%).</li>
            <li><strong>PRIORITY LOAD SHEDDING:</strong> Exceeding capacity sheds lowest priority first: <strong>Terminal (280W) / Charger (180W) → Room Lights (220W) → Closed Bulkheads (60W)</strong>.</li>
            <li><strong>TORCH &amp; STROBE:</strong> Monitor battery via the glowing LED collar on your 3D flashlight. Discharge <code>RMB / V</code> Strobe in emergencies to repel Stalkers/Lurkers instantly.</li>
            <li><strong>EMERGENCY FLARES (<code>G</code>):</strong> 3 flares per shift. Bounces off walls and emits a 12-second crimson safe-light zone that freezes threats even during blackouts.</li>
            <li><strong>LOCKERS &amp; ZERO-HUD:</strong> Press <code>E</code> on slatted steel Maintenance Lockers to conceal yourself; toggle Zero-HUD Immersion in System Options for pure diegetic survival.</li>
          </ul>
        `;
      case 'threats':
        return `
          <div class="threat-list">
            <div class="threat-item">
              <div class="threat-head"><strong>STALKER</strong><span>NIGHT 01+</span></div>
              <div>Hunts in darkness, investigates sprint/door sounds, tracks your eyes, and violently pounds closed bulkhead doors. Hold light (~5.5s) or fire Strobe Burst to force retreat.</div>
            </div>
            <div class="threat-item">
              <div class="threat-head"><strong>LURKER</strong><span>NIGHT 02+</span></div>
              <div>Biomechanical arachnid clinging inverted to dark ceiling conduits before dropping down to ambush. Sweep ceilings and corners before entering; 3.0s of light repels it.</div>
            </div>
            <div class="threat-item">
              <div class="threat-head"><strong>MIMIC</strong><span>NIGHT 03+</span></div>
              <div>Indistinguishable from reinforced SUPPLY-04 crates. Splits open with dark tendrils only when unlit AND outside your FOV. Never turn your back in the dark.</div>
            </div>
            <div class="threat-item">
              <div class="threat-head"><strong>LIGHT-EATER</strong><span>NIGHT 04</span></div>
              <div>Floating Tesla siphon arcing lightning into lit ceiling fixtures to drain generator fuel (2.4/s). Lure away with your flashlight beam or lock behind sealed doors.</div>
            </div>
          </div>
          <div class="control-grid compact">
            <div><strong>NIGHT 01</strong></div><div>2 Fuses · Lab Keycard · 1000W · Stalker</div>
            <div><strong>NIGHT 02</strong></div><div>3 Fuses · Lab Keycard · 950W · +Lurker</div>
            <div><strong>NIGHT 03</strong></div><div>3 Fuses · Lab + Gen Key · 900W · +Mimic</div>
            <div><strong>NIGHT 04</strong></div><div>4 Fuses · Lab + Gen Key · 850W · +Light-eater</div>
          </div>
        `;
    }
  }

  showPause(): void {
    this.currentScreen = 'pause';
    this.tutorialBanner.style.display = 'none';
    this.backdrop.className = 'menu-backdrop pause-scrim';
    this.backdrop.style.display = 'flex';
    this.backdrop.innerHTML = '';

    const stage = document.createElement('div');
    stage.className = 'pause-stage';

    const eyebrow = document.createElement('div');
    eyebrow.className = 'title-eyebrow';
    eyebrow.textContent = 'SHIFT SUSPENDED  //  SUB-LEVEL 04';

    const heading = document.createElement('h1');
    heading.className = 'pause-title';
    heading.textContent = 'PAUSED';

    const rule = document.createElement('div');
    rule.className = 'title-rule';

    const nav = document.createElement('nav');
    nav.className = 'title-nav';

    const addPause = (label: string, onClick: () => void, emphasized = false): void => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `nav-item${emphasized ? ' emphasized' : ''}`;
      btn.textContent = label;
      btn.addEventListener('mouseenter', () => {
        this.callbacks.onUiHover?.();
      });
      btn.addEventListener('click', () => {
        this.callbacks.onUiConfirm?.();
        onClick();
      });
      nav.appendChild(btn);
    };

    addPause(
      'RESUME SHIFT',
      () => {
        this.callbacks.onResume();
      },
      true,
    );
    addPause('FIELD ARCHIVE', () => {
      this.guideReturnScreen = 'pause';
      this.showHowToPlay();
    });
    addPause('SYSTEM OPTIONS', () => {
      this.settingsReturnScreen = 'pause';
      this.showSettings();
    });
    addPause('RESTART NIGHT', () => {
      this.callbacks.onRestartNight();
    });
    addPause('ABORT TO TITLE', () => {
      this.callbacks.onQuitToMain();
    });

    stage.append(eyebrow, heading, rule, nav);
    this.backdrop.appendChild(stage);
  }

  showDeath(
    killer: 'stalker' | 'lurker' | 'mimic' | 'blackout',
    report?: IncidentReportData,
    clipReady = false,
  ): void {
    this.currentScreen = 'death';
    this.tutorialBanner.style.display = 'none';
    this.backdrop.className = 'menu-backdrop death-scrim';
    this.backdrop.style.display = 'flex';
    this.backdrop.innerHTML = '';
    this.deathClipButton = null;

    const titleMap: Record<string, string> = {
      stalker: 'CAUGHT BY THE STALKER',
      lurker: 'AMBUSHED BY A LURKER',
      mimic: 'OVERRUN BY A MIMIC',
      blackout: 'CONSUMED IN THE DARK',
    };

    const stage = document.createElement('div');
    stage.className = 'end-stage';

    const eyebrow = document.createElement('div');
    eyebrow.className = 'end-eyebrow danger';
    eyebrow.textContent = 'BODYCAM SIGNAL TERMINATED';

    const h = document.createElement('h1');
    h.className = 'end-title danger';
    h.textContent = titleMap[killer] ?? 'SIGNAL LOST';

    const rule = document.createElement('div');
    rule.className = 'end-rule danger';

    if (report?.snapshotDataUrl) {
      const pol = document.createElement('div');
      pol.className = 'evidence-polaroid';
      const img = document.createElement('img');
      img.src = report.snapshotDataUrl;
      img.alt = 'Last recovered bodycam frame';
      const cap = document.createElement('div');
      cap.className = 'evidence-polaroid-cap';
      const micTag =
        report.peakMicDb && report.peakMicDb > 35
          ? `MIC PEAK ${Math.round(report.peakMicDb)} dB`
          : `SEED ${report.seed.slice(0, 14)}`;
      cap.innerHTML = `<span>LAST FRAME // ${micTag}</span><b>SIGNAL LOST</b>`;
      pol.append(img, cap);
      stage.append(eyebrow, h, rule, pol);
    } else {
      stage.append(eyebrow, h, rule);
    }

    const hint = document.createElement('p');
    hint.className = 'end-hint';
    hint.textContent = DEATH_HINTS[killer] ?? DEATH_HINTS['stalker'] ?? '';

    const actions = document.createElement('div');
    actions.className = 'end-actions';
    actions.appendChild(
      this.createActionButton('RETRY SHIFT  [R]', 'primary', () => {
        this.callbacks.onRestartNight();
      }),
    );

    const clipBtn = this.createActionButton('SAVE LAST 8S DEATH CLIP (.WEBM)', 'secondary', () => {
      this.callbacks.onDownloadDeathClip?.();
    });
    clipBtn.style.display = clipReady ? 'inline-flex' : 'none';
    this.deathClipButton = clipBtn;
    actions.appendChild(clipBtn);

    if (report) {
      actions.appendChild(
        this.createActionButton('SAVE EVIDENCE POLAROID (PNG)', 'secondary', () => {
          downloadIncidentReportCard(report);
        }),
      );
      actions.appendChild(this.createCopyLinkButton(report.nightNumber, report.seed));
    }
    actions.appendChild(
      this.createActionButton('ABORT TO TITLE', 'secondary', () => {
        this.callbacks.onQuitToMain();
      }),
    );

    stage.append(hint, actions);
    this.backdrop.appendChild(stage);
  }

  showVictory(
    nightNumber: number,
    isFinalNight: boolean,
    evalSummary?: string,
    report?: IncidentReportData,
  ): void {
    this.currentScreen = 'victory';
    this.tutorialBanner.style.display = 'none';
    this.backdrop.className = 'menu-backdrop victory-scrim';
    this.backdrop.style.display = 'flex';
    this.backdrop.innerHTML = '';

    const stage = document.createElement('div');
    stage.className = 'end-stage';

    const topRow = document.createElement('div');
    topRow.className = 'victory-head-row';

    const leftCol = document.createElement('div');
    const eyebrow = document.createElement('div');
    eyebrow.className = 'end-eyebrow success';
    eyebrow.textContent = isFinalNight ? 'ALL SHIFTS CLEARED' : 'GRID RESTORED // AIRLOCK REACHED';

    const h = document.createElement('h1');
    h.className = 'end-title';
    h.textContent = `NIGHT 0${nightNumber} SURVIVED`;
    leftCol.append(eyebrow, h);

    topRow.appendChild(leftCol);

    if (report?.grade) {
      const seal = document.createElement('div');
      seal.className = 'grade-stamp-seal';
      seal.innerHTML = `<span>RANK</span><strong>${report.grade}</strong>`;
      topRow.appendChild(seal);
    }

    const rule = document.createElement('div');
    rule.className = 'end-rule success';

    const summary = document.createElement('p');
    summary.className = 'end-hint';
    summary.textContent = evalSummary
      ? `${evalSummary} — ${isFinalNight ? 'Facility emergency power stabilized.' : 'Prepare for next shift.'}`
      : 'Breaker restored and airlock reached.';

    const actions = document.createElement('div');
    actions.className = 'end-actions';
    if (!isFinalNight) {
      actions.appendChild(
        this.createActionButton(`PROCEED TO NIGHT 0${nightNumber + 1}  [ENTER]`, 'primary', () => {
          this.callbacks.onNextNight();
        }),
      );
    }
    if (report) {
      actions.appendChild(
        this.createActionButton('SAVE EVIDENCE POLAROID (PNG)', 'secondary', () => {
          downloadIncidentReportCard(report);
        }),
      );
      actions.appendChild(this.createCopyLinkButton(report.nightNumber, report.seed));
    }
    actions.append(
      this.createActionButton('REPLAY SHIFT  [R]', 'secondary', () => {
        this.callbacks.onRestartNight();
      }),
      this.createActionButton('RETURN TO TITLE', 'secondary', () => {
        this.callbacks.onQuitToMain();
      }),
    );

    stage.append(topRow, rule, summary, actions);
    this.backdrop.appendChild(stage);
  }

  private showSettings(): void {
    this.currentScreen = 'settings';
    this.backdrop.className = 'menu-backdrop modal-scrim';
    this.backdrop.style.display = 'flex';
    this.backdrop.innerHTML = '';

    const panel = this.createArchitecturalPanel(
      'SYSTEM OPTIONS',
      'Hardware presets, controls, audio, and accessibility apply immediately.',
    );

    const form = document.createElement('div');
    form.className = 'settings-form';

    form.appendChild(
      this.createSegmentedRow(
        'GRAPHICS QUALITY',
        ['low', 'medium', 'high'],
        this.settings.quality,
        (val) => {
          this.updateSettings({ quality: val as QualityPreset });
        },
        'HIGH enables live wet floor reflections, Depth-SSAO, HDR bloom & 1024px flashlight shadows.',
      ),
    );

    form.appendChild(
      this.createRangeRow(
        'LOOK SENSITIVITY',
        0.4,
        2.5,
        0.1,
        this.settings.sensitivity,
        (val) => {
          this.updateSettings({ sensitivity: val });
        },
      ),
    );

    form.appendChild(
      this.createRangeRow(
        'MASTER AUDIO (%)',
        0,
        100,
        5,
        this.settings.volume,
        (val) => {
          this.updateSettings({ volume: val });
        },
      ),
    );

    form.appendChild(
      this.createToggleRow(
        'AUDIO SUBTITLES',
        this.settings.subtitles,
        (checked) => {
          this.updateSettings({ subtitles: checked });
        },
        'Display captions for occluded footsteps, door pounds, freezes, and grid events.',
      ),
    );

    form.appendChild(
      this.createToggleRow(
        'REDUCED MOTION',
        this.settings.reducedMotion,
        (checked) => {
          this.updateSettings({ reducedMotion: checked });
        },
        'Disables head-bob, viewmodel sway, CRT camera dolly, catch shake, and chromatic distortion.',
      ),
    );

    form.appendChild(
      this.createToggleRow(
        'FLICKER REDUCTION',
        this.settings.flickerReduction,
        (checked) => {
          this.updateSettings({ flickerReduction: checked });
        },
        'Photosensitivity safe: smooth dimming replaces rapid strobes and fluorescent sputters.',
      ),
    );

    form.appendChild(
      this.createToggleRow(
        'BODYCAM OPTICS',
        this.settings.bodycamMode !== false,
        (checked) => {
          this.updateSettings({ bodycamMode: checked });
        },
        'Wide-angle bodycam lens curvature, low-light CMOS grain, handheld sway & live REC timestamp.',
      ),
    );

    form.appendChild(
      this.createToggleRow(
        'REAL MICROPHONE MODE',
        Boolean(this.settings.micEnabled),
        (checked) => {
          this.callbacks.onToggleMicMode?.(checked);
        },
        'Threats react to your actual microphone—speaking, gasping, or screaming draws them straight to you.',
      ),
    );

    form.appendChild(
      this.createToggleRow(
        'ZERO-HUD IMMERSION',
        Boolean(this.settings.immersiveHud),
        (checked) => {
          this.updateSettings({ immersiveHud: checked });
        },
        'Removes HUD meters—survive strictly via the 3D flashlight LED ring, desk CRT & [Tab] Wrist Tablet.',
      ),
    );

    const actions = document.createElement('div');
    actions.className = 'sheet-actions';
    actions.appendChild(
      this.createActionButton('BACK', 'secondary', () => {
        if (this.settingsReturnScreen === 'pause') {
          this.showPause();
        } else {
          this.showMain();
        }
      }),
    );

    panel.append(form, actions);
    this.backdrop.appendChild(panel);
  }

  private updateSettings(patch: Partial<GameSettings>): void {
    this.settings = { ...this.settings, ...patch };
    this.callbacks.onSettingsChange(this.settings);
  }

  private createArchitecturalPanel(title: string, subtitle: string, wide = false): HTMLDivElement {
    const panel = document.createElement('div');
    panel.className = `arch-panel${wide ? ' wide' : ''}`;

    const h = document.createElement('h1');
    h.className = 'arch-panel-title';
    h.textContent = title;

    const p = document.createElement('p');
    p.className = 'arch-panel-sub';
    p.textContent = subtitle;

    const rule = document.createElement('div');
    rule.className = 'hairline-rule';

    panel.append(h, p, rule);
    return panel;
  }

  private createCopyLinkButton(nightNumber: number, seed: string): HTMLButtonElement {
    const btn = this.createActionButton('COPY CHALLENGE LINK', 'secondary', () => {
      const url = buildChallengeShareUrl(nightNumber, seed);
      const clip = (navigator as Partial<Navigator>).clipboard;
      if (clip) {
        void clip.writeText(url).catch(() => undefined);
      }
      btn.textContent = 'LINK COPIED';
      window.setTimeout(() => {
        btn.textContent = 'COPY CHALLENGE LINK';
      }, 1800);
    });
    return btn;
  }

  private createActionButton(
    label: string,
    variant: 'primary' | 'secondary',
    onClick: () => void,
  ): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `action-btn ${variant}`;
    btn.textContent = label;
    btn.addEventListener('mouseenter', () => {
      this.callbacks.onUiHover?.();
    });
    btn.addEventListener('click', () => {
      this.callbacks.onUiConfirm?.();
      onClick();
    });
    return btn;
  }

  private createSegmentedRow(
    label: string,
    options: readonly string[],
    current: string,
    onChange: (value: string) => void,
    hint?: string,
  ): HTMLDivElement {
    const wrap = document.createElement('div');
    wrap.className = 'setting-group';
    const row = document.createElement('div');
    row.className = 'setting-row';
    const span = document.createElement('span');
    span.textContent = label;

    const seg = document.createElement('div');
    seg.className = 'seg-control';
    let activeVal = current;

    const btns: HTMLButtonElement[] = [];
    for (const opt of options) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `seg-btn${opt === activeVal ? ' active' : ''}`;
      b.textContent = opt.toUpperCase();
      b.addEventListener('click', () => {
        activeVal = opt;
        this.callbacks.onUiConfirm?.();
        for (const other of btns) {
          other.classList.toggle('active', other === b);
        }
        onChange(opt);
      });
      btns.push(b);
      seg.appendChild(b);
    }

    row.append(span, seg);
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
  ): HTMLDivElement {
    const wrap = document.createElement('div');
    wrap.className = 'setting-group';
    const row = document.createElement('label');
    row.className = 'setting-row';
    const span = document.createElement('span');
    span.textContent = label;

    const right = document.createElement('div');
    right.className = 'range-wrap';
    const valReadout = document.createElement('span');
    valReadout.className = 'range-val';
    valReadout.textContent = String(current);

    const input = document.createElement('input');
    input.type = 'range';
    input.className = 'tactical-range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(current);
    input.addEventListener('input', () => {
      const num = Number(input.value);
      valReadout.textContent = String(num);
      onChange(num);
    });

    right.append(input, valReadout);
    row.append(span, right);
    wrap.appendChild(row);
    return wrap;
  }

  private createToggleRow(
    label: string,
    checked: boolean,
    onChange: (checked: boolean) => void,
    hint?: string,
  ): HTMLDivElement {
    const wrap = document.createElement('div');
    wrap.className = 'setting-group';
    const row = document.createElement('div');
    row.className = 'setting-row';
    const span = document.createElement('span');
    span.textContent = label;

    let state = checked;
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = `hw-toggle${state ? ' on' : ''}`;
    toggleBtn.setAttribute('aria-pressed', String(state));
    toggleBtn.innerHTML = `<span class="hw-toggle-led"></span><span class="hw-toggle-text">${state ? 'ON' : 'OFF'}</span>`;
    toggleBtn.addEventListener('click', () => {
      state = !state;
      this.callbacks.onUiConfirm?.();
      toggleBtn.classList.toggle('on', state);
      toggleBtn.setAttribute('aria-pressed', String(state));
      const txt = toggleBtn.querySelector('.hw-toggle-text');
      if (txt) txt.textContent = state ? 'ON' : 'OFF';
      onChange(state);
    });

    row.append(span, toggleBtn);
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
