import type { MicCaptureState } from '../audio/micDetector';

export interface BodycamOverlayState {
  elapsedSeconds: number;
  nightNumber: number;
  roomCode: string;
  micStatus: MicCaptureState;
  micLevel: number;
  micDecibels: number;
  micAlertActive: boolean;
  recordingClip: boolean;
}

/**
 * Authentic found-footage / tactical bodycam frame overlay:
 * - Corner optical framing ticks & subtle lens housing mask
 * - Top-center/right blinking REC badge, live wall-clock/shift timecode, Axon-style unit ID
 * - Live 8-bar reactive Microphone VU meter that flashes crimson when your real voice alerts threats
 */
export class BodycamOverlay {
  private readonly root: HTMLDivElement;
  private readonly stampEl: HTMLDivElement;
  private readonly timeEl: HTMLSpanElement;
  private readonly metaEl: HTMLSpanElement;
  private readonly micWrap: HTMLDivElement;
  private readonly micLabel: HTMLSpanElement;
  private readonly micBars: HTMLSpanElement[] = [];

  constructor() {
    this.root = document.createElement('div');
    this.root.className = 'bodycam-overlay';
    this.root.style.display = 'none';

    // Subtle wide-angle lens corner brackets
    const brackets = document.createElement('div');
    brackets.className = 'bodycam-brackets';
    brackets.innerHTML =
      '<i class="bc-c tl"></i><i class="bc-c tr"></i><i class="bc-c bl"></i><i class="bc-c br"></i>';

    // Top-center Axon-style bodycam telemetry header
    this.stampEl = document.createElement('div');
    this.stampEl.className = 'bodycam-stamp';

    const recRow = document.createElement('div');
    recRow.className = 'bodycam-rec-row';
    const dot = document.createElement('i');
    dot.className = 'bodycam-rec-dot';
    this.timeEl = document.createElement('span');
    this.timeEl.className = 'bodycam-time';
    this.timeEl.textContent = 'REC  02:00:00:00';
    recRow.append(dot, this.timeEl);

    this.metaEl = document.createElement('div');
    this.metaEl.className = 'bodycam-meta';
    this.metaEl.textContent = 'AX-04 BODYCAM  //  SEC  //  N01';

    this.stampEl.append(recRow, this.metaEl);

    // Bottom-center live real-microphone VU bar (only loud/crimson when mic hears player)
    this.micWrap = document.createElement('div');
    this.micWrap.className = 'bodycam-mic-strip';

    this.micLabel = document.createElement('span');
    this.micLabel.className = 'bodycam-mic-label';
    this.micLabel.textContent = 'MIC OFF';

    const barRack = document.createElement('div');
    barRack.className = 'bodycam-mic-bars';
    for (let i = 0; i < 8; i++) {
      const bar = document.createElement('span');
      bar.className = 'bodycam-mic-bar';
      this.micBars.push(bar);
      barRack.appendChild(bar);
    }

    this.micWrap.append(this.micLabel, barRack);
    this.root.append(brackets, this.stampEl, this.micWrap);
    document.body.appendChild(this.root);
  }

  setVisible(visible: boolean): void {
    this.root.style.display = visible ? 'block' : 'none';
    document.body.classList.toggle('bodycam-active', visible);
  }

  update(state: BodycamOverlayState): void {
    const totalSec = Math.floor(state.elapsedSeconds);
    const hrs = 2 + Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const frames = Math.floor((state.elapsedSeconds % 1) * 30);

    const pad = (n: number): string => String(n).padStart(2, '0');
    const recTag = state.recordingClip ? 'REC' : 'CAM';
    this.timeEl.textContent = `${recTag}  ${pad(hrs)}:${pad(mins)}:${pad(secs)}:${pad(frames)}`;
    this.metaEl.textContent = `AX-04 BODYCAM  //  ${state.roomCode}  //  SHIFT 0${state.nightNumber}`;

    const micLive = state.micStatus === 'active';
    this.micWrap.classList.toggle('live', micLive);
    this.micWrap.classList.toggle('alert', micLive && state.micAlertActive);

    if (micLive) {
      this.micLabel.textContent = state.micAlertActive
        ? `VOICE HEARD  ${state.micDecibels} dB`
        : `MIC LIVE  ${state.micDecibels} dB`;
      const litCount = Math.round(Math.max(0, Math.min(1, state.micLevel)) * this.micBars.length);
      this.micBars.forEach((bar, idx) => {
        bar.classList.toggle('lit', idx < litCount);
        bar.classList.toggle('hot', idx < litCount && idx >= 5);
      });
    } else if (state.micStatus === 'denied') {
      this.micLabel.textContent = 'MIC BLOCKED';
      for (const bar of this.micBars) bar.classList.remove('lit', 'hot');
    } else {
      this.micLabel.textContent = 'MIC OFF';
      for (const bar of this.micBars) bar.classList.remove('lit', 'hot');
    }
  }

  dispose(): void {
    document.body.classList.remove('bodycam-active');
    this.root.remove();
  }
}
