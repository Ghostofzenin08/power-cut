export interface NightConfig {
  nightNumber: number;
  title: string;
  requiredFuses: number;
  keycards: readonly { id: string; label: string }[];
  generatorCapacityWatts: number;
  fuelBurnPerKw: number;
  eventMinSeconds: number;
  eventMaxSeconds: number;
  entities: {
    stalker: boolean;
    lurker: boolean;
    mimic: boolean;
    lightEater: boolean;
  };
}

export const NIGHT_CONFIGS: readonly NightConfig[] = [
  {
    nightNumber: 1,
    title: 'Night 1: Grid Failure',
    requiredFuses: 2,
    keycards: [{ id: 'key_lab', label: 'Lab Keycard' }],
    generatorCapacityWatts: 1000,
    fuelBurnPerKw: 0.9,
    eventMinSeconds: 38,
    eventMaxSeconds: 55,
    entities: { stalker: true, lurker: false, mimic: false, lightEater: false },
  },
  {
    nightNumber: 2,
    title: 'Night 2: Dark Corners',
    requiredFuses: 3,
    keycards: [{ id: 'key_lab', label: 'Lab Keycard' }],
    generatorCapacityWatts: 950,
    fuelBurnPerKw: 1.05,
    eventMinSeconds: 30,
    eventMaxSeconds: 46,
    entities: { stalker: true, lurker: true, mimic: false, lightEater: false },
  },
  {
    nightNumber: 3,
    title: 'Night 3: False Crates',
    requiredFuses: 3,
    keycards: [
      { id: 'key_lab', label: 'Lab Keycard' },
      { id: 'key_gen', label: 'Generator Keycard' },
    ],
    generatorCapacityWatts: 900,
    fuelBurnPerKw: 1.15,
    eventMinSeconds: 24,
    eventMaxSeconds: 38,
    entities: { stalker: true, lurker: true, mimic: true, lightEater: false },
  },
  {
    nightNumber: 4,
    title: 'Night 4: Total Blackout',
    requiredFuses: 4,
    keycards: [
      { id: 'key_lab', label: 'Lab Keycard' },
      { id: 'key_gen', label: 'Generator Keycard' },
    ],
    generatorCapacityWatts: 850,
    fuelBurnPerKw: 1.25,
    eventMinSeconds: 20,
    eventMaxSeconds: 32,
    entities: { stalker: true, lurker: true, mimic: true, lightEater: true },
  },
];

export function getNightConfig(nightNumber: number): NightConfig {
  const idx = Math.max(0, Math.min(NIGHT_CONFIGS.length - 1, nightNumber - 1));
  const cfg = NIGHT_CONFIGS[idx];
  if (!cfg) {
    throw new Error(`Invalid night number: ${nightNumber}`);
  }
  return cfg;
}

export interface PickupItemDef {
  id: string;
  kind: 'fuse' | 'keycard' | 'battery';
  keycardId?: string;
  label: string;
  x: number;
  y: number;
  z: number;
  collected: boolean;
}

export interface BreakerPanelDef {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  installedFuses: number;
  requiredFuses: number;
}

export interface ExitDoorDef {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
}

export interface ObjectiveSnapshot {
  nightNumber: number;
  title: string;
  carriedFuses: number;
  installedFuses: number;
  requiredFuses: number;
  collectedKeycards: string[];
  breakerRestored: boolean;
  exitUnlocked: boolean;
  shiftComplete: boolean;
}

/**
 * Pure simulation for the night's fuse/breaker/keycard/exit objective chain.
 */
export class ObjectiveManager {
  readonly night: NightConfig;
  readonly items: PickupItemDef[];
  readonly breaker: BreakerPanelDef;
  readonly exit: ExitDoorDef;

  private carriedFuses = 0;
  private readonly ownedKeycards = new Set<string>();
  private shiftComplete = false;

  constructor(
    night: NightConfig,
    items: PickupItemDef[],
    breaker: BreakerPanelDef,
    exit: ExitDoorDef,
  ) {
    this.night = night;
    this.items = items;
    this.breaker = breaker;
    this.exit = exit;
  }

  collectItem(itemId: string): PickupItemDef | null {
    const item = this.items.find((i) => i.id === itemId && !i.collected);
    if (!item) return null;

    item.collected = true;
    if (item.kind === 'fuse') {
      this.carriedFuses += 1;
    } else if (item.keycardId) {
      this.ownedKeycards.add(item.keycardId);
    }
    return item;
  }

  hasKeycard(keycardId: string): boolean {
    return this.ownedKeycards.has(keycardId);
  }

  /** Inserts carried fuses into the breaker panel. Returns number of newly installed fuses. */
  insertFusesIntoBreaker(): number {
    if (this.carriedFuses <= 0) return 0;
    const needed = this.breaker.requiredFuses - this.breaker.installedFuses;
    if (needed <= 0) return 0;

    const toInstall = Math.min(this.carriedFuses, needed);
    this.carriedFuses -= toInstall;
    this.breaker.installedFuses += toInstall;
    return toInstall;
  }

  isBreakerRestored(): boolean {
    return this.breaker.installedFuses >= this.breaker.requiredFuses;
  }

  tryExit(): boolean {
    if (!this.isBreakerRestored()) return false;
    this.shiftComplete = true;
    return true;
  }

  getSnapshot(): ObjectiveSnapshot {
    const restored = this.isBreakerRestored();
    return {
      nightNumber: this.night.nightNumber,
      title: this.night.title,
      carriedFuses: this.carriedFuses,
      installedFuses: this.breaker.installedFuses,
      requiredFuses: this.breaker.requiredFuses,
      collectedKeycards: Array.from(this.ownedKeycards),
      breakerRestored: restored,
      exitUnlocked: restored,
      shiftComplete: this.shiftComplete,
    };
  }
}
