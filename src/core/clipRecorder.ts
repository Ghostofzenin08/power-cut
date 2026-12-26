export interface RecorderSlotTiming {
  active: boolean;
  elapsedSeconds: number;
}

/**
 * Pure selector for staggered dual-recorder ping-pong capture:
 * picks the active recorder slot with the richest valid window (preferring 3.5..9.5s)
 * so every finalized Death Clip has an intact WebM container header and spans 4-8 seconds.
 */
export function selectBestRecorderSlot(
  slots: readonly RecorderSlotTiming[],
  minIdealSeconds = 3.5,
): number {
  let bestIdx = -1;
  let bestScore = -1;
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    if (!slot || !slot.active) continue;
    const meetsIdeal = slot.elapsedSeconds >= minIdealSeconds ? 100 : 0;
    const score = meetsIdeal + Math.min(12, slot.elapsedSeconds);
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestIdx;
}

interface InternalSlot {
  recorder: MediaRecorder | null;
  chunks: Blob[];
  startedAtMs: number;
  active: boolean;
}

/**
 * Zero-backend rolling 4-8 second WebM Bodycam Death Clip recorder.
 * Runs two staggered MediaRecorder instances off canvas.captureStream() + optional AudioEngine stream
 * so stopping on death immediately yields a valid, ready-to-post video+audio clip.
 */
export class RollingClipRecorder {
  private readonly slots: [InternalSlot, InternalSlot] = [
    { recorder: null, chunks: [], startedAtMs: 0, active: false },
    { recorder: null, chunks: [], startedAtMs: 0, active: false },
  ];
  private stream: MediaStream | null = null;
  private mimeType = 'video/webm';
  private running = false;
  private cycleTimer = 0;
  private nextSlotToRotate = 0;
  private lastFinalizedBlob: Blob | null = null;

  static isSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof MediaRecorder !== 'undefined' &&
      typeof HTMLCanvasElement !== 'undefined' &&
      'captureStream' in HTMLCanvasElement.prototype
    );
  }

  isRunning(): boolean {
    return this.running;
  }

  getLatestClip(): Blob | null {
    return this.lastFinalizedBlob;
  }

  clearClip(): void {
    this.lastFinalizedBlob = null;
  }

  start(canvas: HTMLCanvasElement, audioStream?: MediaStream | null): boolean {
    if (!RollingClipRecorder.isSupported()) return false;
    this.stop();

    try {
      const videoStream = canvas.captureStream(30);
      const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
      if (audioStream) {
        tracks.push(...audioStream.getAudioTracks());
      }
      this.stream = new MediaStream(tracks);
      this.mimeType = this.pickMimeType();
      this.running = true;
      this.cycleTimer = 0;
      this.nextSlotToRotate = 1;
      this.lastFinalizedBlob = null;

      this.startSlot(0);
      return true;
    } catch {
      this.stop();
      return false;
    }
  }

  /** Called from render loop to stagger-rotate slots every 4s (max window 8s). */
  tick(dt: number): void {
    if (!this.running || !this.stream) return;
    this.cycleTimer += Math.max(0, dt);
    if (this.cycleTimer >= 4.0) {
      this.cycleTimer = 0;
      const slotIdx = this.nextSlotToRotate;
      this.nextSlotToRotate = slotIdx === 0 ? 1 : 0;
      this.restartSlot(slotIdx);
    }
  }

  /**
   * Freezes the best 4-8s recording window and resolves with a complete playable WebM Blob.
   */
  async finalizeClip(): Promise<Blob | null> {
    if (!this.running) return this.lastFinalizedBlob;
    const now = performance.now();
    const timings: RecorderSlotTiming[] = this.slots.map((s) => ({
      active: s.active && s.recorder !== null,
      elapsedSeconds: s.active ? (now - s.startedAtMs) / 1000 : 0,
    }));
    const winnerIdx = selectBestRecorderSlot(timings);
    if (winnerIdx < 0) {
      this.stop();
      return null;
    }

    const winner = this.slots[winnerIdx];
    const otherIdx = winnerIdx === 0 ? 1 : 0;
    this.abortSlot(otherIdx);
    this.running = false;

    if (!winner?.recorder) {
      this.cleanupStream();
      return null;
    }

    const rec = winner.recorder;
    const blob = await new Promise<Blob | null>((resolve) => {
      const finish = (): void => {
        const out =
          winner.chunks.length > 0 ? new Blob(winner.chunks, { type: this.mimeType }) : null;
        resolve(out);
      };
      rec.onstop = finish;
      try {
        if (rec.state !== 'inactive') {
          rec.stop();
        } else {
          finish();
        }
      } catch {
        finish();
      }
    });

    winner.recorder = null;
    winner.active = false;
    winner.chunks = [];
    this.cleanupStream();
    this.lastFinalizedBlob = blob;
    return blob;
  }

  stop(): void {
    this.running = false;
    this.abortSlot(0);
    this.abortSlot(1);
    this.cleanupStream();
  }

  downloadLatestClip(filename = 'power-cut-death-clip.webm'): boolean {
    if (!this.lastFinalizedBlob || typeof document === 'undefined') return false;
    const url = URL.createObjectURL(this.lastFinalizedBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 3000);
    return true;
  }

  private pickMimeType(): string {
    const candidates = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
    ];
    for (const mime of candidates) {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    }
    return 'video/webm';
  }

  private startSlot(idx: number): void {
    const slot = this.slots[idx];
    if (!slot || !this.stream) return;
    slot.chunks = [];
    try {
      const rec = new MediaRecorder(this.stream, {
        mimeType: this.mimeType,
        videoBitsPerSecond: 2_600_000,
      });
      rec.ondataavailable = (ev: BlobEvent) => {
        if (ev.data.size > 0) {
          slot.chunks.push(ev.data);
        }
      };
      rec.start(500);
      slot.recorder = rec;
      slot.startedAtMs = performance.now();
      slot.active = true;
    } catch {
      slot.recorder = null;
      slot.active = false;
    }
  }

  private restartSlot(idx: number): void {
    this.abortSlot(idx);
    this.startSlot(idx);
  }

  private abortSlot(idx: number): void {
    const slot = this.slots[idx];
    if (!slot) return;
    if (slot.recorder) {
      slot.recorder.ondataavailable = null;
      slot.recorder.onstop = null;
      try {
        if (slot.recorder.state !== 'inactive') {
          slot.recorder.stop();
        }
      } catch {
        // Ignore stop errors during teardown
      }
      slot.recorder = null;
    }
    slot.chunks = [];
    slot.active = false;
  }

  private cleanupStream(): void {
    if (this.stream) {
      // Only stop video tracks owned by canvas.captureStream; leave shared audio tracks alive
      for (const track of this.stream.getVideoTracks()) {
        track.stop();
      }
      this.stream = null;
    }
  }
}
