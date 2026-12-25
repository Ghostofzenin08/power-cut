import { SeededRandom } from '../core/prng';
import type { Vec3Like } from '../world/collision';

export type DirectorPhase = 'buildup' | 'peak' | 'sustain' | 'relief';

export type MicroScareKind = 'pipe_groan' | 'water_drip' | 'vent_rattle' | 'light_sputter';

export interface DirectorMicroScare {
  kind: MicroScareKind;
  roomId: string;
  position: Vec3Like;
}

export interface DirectorTickResult {
  phase: DirectorPhase;
  stress: number;
  stalkerSpeedMultiplier: number;
  sputteringRoomId: string | null;
  microScare: DirectorMicroScare | null;
}

const SCARE_SPOTS: readonly { roomId: string; pos: Vec3Like }[] = [
  { roomId: 'main_corridor', pos: { x: -4.2, y: 2.8, z: -6.0 } },
  { roomId: 'main_corridor', pos: { x: 4.0, y: 0.2, z: -5.8 } },
  { roomId: 'storage_room', pos: { x: -11.0, y: 3.0, z: -6.0 } },
  { roomId: 'generator_bay', pos: { x: 11.5, y: 2.6, z: -6.0 } },
  { roomId: 'research_lab', pos: { x: 0.0, y: 2.9, z: -12.0 } },
];

/**
 * Pure deterministic Alien: Isolation-style 2-Brain AI Pacing Director.
 * Tracks player stress across buildup -> peak -> sustain -> relief cycles,
 * modulating threat intensity and orchestrating atmospheric facility micro-scares.
 */
export class AiDirector {
  private readonly rng: SeededRandom;
  private phase: DirectorPhase = 'buildup';
  private phaseTimer = 0;
  private stress = 0;
  private scareCooldown = 12;
  private sputterRoomId: string | null = null;
  private sputterTimer = 0;

  constructor(seed: string | number = 'director-v3') {
    this.rng = new SeededRandom(`${seed}-ai-director`);
  }

  reset(): void {
    this.phase = 'buildup';
    this.phaseTimer = 0;
    this.stress = 0;
    this.scareCooldown = 10;
    this.sputterRoomId = null;
    this.sputterTimer = 0;
  }

  getPhase(): DirectorPhase {
    return this.phase;
  }

  update(dt: number, threatTension: number, blackout: boolean): DirectorTickResult {
    const safeDt = Math.max(0, dt);
    this.phaseTimer += safeDt;

    if (this.sputterTimer > 0) {
      this.sputterTimer = Math.max(0, this.sputterTimer - safeDt);
      if (this.sputterTimer === 0) {
        this.sputterRoomId = null;
      }
    }

    // Track rolling psychological stress in [0, 1]
    const stressDelta =
      threatTension > 0.35 ? (threatTension * 0.22 + (blackout ? 0.08 : 0)) : -0.09;
    this.stress = Math.max(0, Math.min(1, this.stress + stressDelta * safeDt));

    // Pacing state transitions
    if (this.phase === 'buildup') {
      if (this.stress >= 0.55 || this.phaseTimer >= 28) {
        this.phase = 'peak';
        this.phaseTimer = 0;
      }
    } else if (this.phase === 'peak') {
      if (this.stress >= 0.82 || this.phaseTimer >= 16) {
        this.phase = 'sustain';
        this.phaseTimer = 0;
      }
    } else if (this.phase === 'sustain') {
      if (this.phaseTimer >= 14) {
        this.phase = 'relief';
        this.phaseTimer = 0;
      }
    } else {
      // 'relief' breather window so terror peaks hit harder afterward
      if (this.phaseTimer >= 18 || (this.phaseTimer >= 8 && this.stress < 0.2)) {
        this.phase = 'buildup';
        this.phaseTimer = 0;
      }
    }

    // Orchestrate eerie micro-scares during buildup / peak troughs
    let microScare: DirectorMicroScare | null = null;
    this.scareCooldown -= safeDt;
    if (this.scareCooldown <= 0 && (this.phase === 'buildup' || this.phase === 'peak')) {
      this.scareCooldown = this.rng.range(11, 21);
      const spot = this.rng.pick(SCARE_SPOTS);
      const kinds: readonly MicroScareKind[] = [
        'pipe_groan',
        'water_drip',
        'vent_rattle',
        'light_sputter',
      ];
      const kind = this.rng.pick(kinds);
      if (kind === 'light_sputter') {
        this.sputterRoomId = spot.roomId;
        this.sputterTimer = 3.2;
      }
      microScare = { kind, roomId: spot.roomId, position: spot.pos };
    }

    const stalkerSpeedMultiplier =
      this.phase === 'peak'
        ? 1.12
        : this.phase === 'sustain'
          ? 1.06
          : this.phase === 'relief'
            ? 0.88
            : 1.0;

    return {
      phase: this.phase,
      stress: this.stress,
      stalkerSpeedMultiplier,
      sputteringRoomId: this.sputterRoomId,
      microScare,
    };
  }
}
