export type PowerCategory = 'terminal' | 'light' | 'door';

export type PowerEventType = 'none' | 'brownout' | 'surge';

export interface PowerConsumer {
  id: string;
  label: string;
  category: PowerCategory;
  /** Higher priority stays powered longer during overload (e.g. terminal=1, light=2, door=3). */
  priority: number;
  /** Nominal power draw in watts (>= 0). */
  baseWatts: number;
  /** Whether the user/system has switched this consumer on. */
  requestedOn: boolean;
  /** Actual powered state after capacity shedding and blackout checks. */
  active: boolean;
  /** Deterministic tie-breaker when priorities match (lower sheds first). */
  shedOrder: number;
}

export interface PowerGridConfig {
  maxFuel?: number;
  initialFuel?: number;
  baseCapacityWatts?: number;
  baseIdleFuelDrain?: number;
  fuelBurnPerKw?: number;
}

export interface PowerSnapshot {
  fuel: number;
  maxFuel: number;
  fuelPercent: number;
  loadWatts: number;
  capacityWatts: number;
  loadPercent: number;
  isBlackout: boolean;
  activeEvent: PowerEventType;
  eventTimeRemaining: number;
  shedCountLastTick: number;
  lightDimFactor: number;
}

/**
 * Pure simulation of the facility's shared power budget:
 * generator fuel, consumer demand, priority load shedding, brownouts, surges, and blackouts.
 */
export class PowerGrid {
  readonly maxFuel: number;
  readonly baseCapacityWatts: number;
  readonly baseIdleFuelDrain: number;
  readonly fuelBurnPerKw: number;

  private fuel: number;
  private isBlackout = false;
  private activeEvent: PowerEventType = 'none';
  private eventTimeRemaining = 0;
  private currentLoadWatts = 0;
  private effectiveCapacityWatts: number;
  private shedCountLastTick = 0;
  private nextShedOrder = 0;
  private readonly consumers = new Map<string, PowerConsumer>();

  constructor(config: PowerGridConfig = {}) {
    this.maxFuel = Math.max(1, config.maxFuel ?? 100);
    this.fuel = Math.max(0, Math.min(this.maxFuel, config.initialFuel ?? this.maxFuel));
    this.baseCapacityWatts = Math.max(0, config.baseCapacityWatts ?? 900);
    this.baseIdleFuelDrain = Math.max(0, config.baseIdleFuelDrain ?? 0.12);
    this.fuelBurnPerKw = Math.max(0, config.fuelBurnPerKw ?? 1.15);
    this.effectiveCapacityWatts = this.baseCapacityWatts;
    this.isBlackout = this.fuel <= 0;
  }

  registerConsumer(input: {
    id: string;
    label: string;
    category: PowerCategory;
    priority: number;
    baseWatts: number;
    requestedOn: boolean;
  }): PowerConsumer {
    const consumer: PowerConsumer = {
      id: input.id,
      label: input.label,
      category: input.category,
      priority: input.priority,
      baseWatts: Math.max(0, input.baseWatts),
      requestedOn: input.requestedOn,
      active: false,
      shedOrder: this.nextShedOrder++,
    };
    this.consumers.set(consumer.id, consumer);
    return consumer;
  }

  getConsumer(id: string): PowerConsumer | undefined {
    return this.consumers.get(id);
  }

  getAllConsumers(): PowerConsumer[] {
    return Array.from(this.consumers.values());
  }

  setConsumerRequested(id: string, on: boolean): boolean {
    const consumer = this.consumers.get(id);
    if (!consumer) return false;
    if (this.isBlackout && on) {
      consumer.requestedOn = false;
      consumer.active = false;
      return false;
    }
    consumer.requestedOn = on;
    return true;
  }

  triggerEvent(event: PowerEventType, durationSeconds = 8): void {
    if (this.isBlackout || event === 'none') {
      this.activeEvent = 'none';
      this.eventTimeRemaining = 0;
      return;
    }
    this.activeEvent = event;
    this.eventTimeRemaining = Math.max(0.5, durationSeconds);
  }

  refuel(amount: number): void {
    const clampedAdd = Math.max(0, amount);
    this.fuel = Math.min(this.maxFuel, this.fuel + clampedAdd);
    if (this.fuel > 0) {
      this.isBlackout = false;
    }
  }

  /** External fuel drain (e.g., Light-eater siphoning power). Clamped >= 0. */
  drainFuel(amount: number): void {
    const clampedDrain = Math.max(0, amount);
    this.fuel = Math.max(0, this.fuel - clampedDrain);
    if (this.fuel <= 0) {
      this.forceBlackout();
    }
  }

  /**
   * Advances generator fuel, evaluates capacity vs demand, sheds excess load by priority,
   * and triggers blackout if fuel reaches 0.
   */
  update(dt: number): PowerSnapshot {
    const safeDt = Math.max(0, dt);
    this.shedCountLastTick = 0;

    if (this.eventTimeRemaining > 0) {
      this.eventTimeRemaining = Math.max(0, this.eventTimeRemaining - safeDt);
      if (this.eventTimeRemaining === 0) {
        this.activeEvent = 'none';
      }
    }

    if (this.fuel <= 0) {
      this.forceBlackout();
      return this.getSnapshot();
    }

    // Effective capacity & surge demand multiplier
    this.effectiveCapacityWatts =
      this.activeEvent === 'brownout'
        ? Math.floor(this.baseCapacityWatts * 0.6)
        : this.baseCapacityWatts;
    const demandMultiplier = this.activeEvent === 'surge' ? 1.35 : 1.0;

    // Activate requested consumers
    let totalWatts = 0;
    const activeList: PowerConsumer[] = [];
    for (const consumer of this.consumers.values()) {
      if (consumer.requestedOn) {
        consumer.active = true;
        totalWatts += consumer.baseWatts * demandMultiplier;
        activeList.push(consumer);
      } else {
        consumer.active = false;
      }
    }

    // Priority shedding if demand exceeds capacity
    if (totalWatts > this.effectiveCapacityWatts) {
      activeList.sort((a, b) => {
        if (a.priority !== b.priority) return a.priority - b.priority;
        if (a.shedOrder !== b.shedOrder) return a.shedOrder - b.shedOrder;
        return a.id.localeCompare(b.id);
      });

      for (const consumer of activeList) {
        if (totalWatts <= this.effectiveCapacityWatts) break;
        consumer.active = false;
        consumer.requestedOn = false;
        totalWatts = Math.max(0, totalWatts - consumer.baseWatts * demandMultiplier);
        this.shedCountLastTick += 1;
      }
    }

    this.currentLoadWatts = Math.max(0, Math.round(totalWatts));

    // Burn generator fuel
    const fuelRate = this.baseIdleFuelDrain + (this.currentLoadWatts / 1000) * this.fuelBurnPerKw;
    this.fuel = Math.max(0, this.fuel - fuelRate * safeDt);

    if (this.fuel <= 0) {
      this.forceBlackout();
    }

    return this.getSnapshot();
  }

  getSnapshot(): PowerSnapshot {
    const loadPercent =
      this.effectiveCapacityWatts > 0
        ? Math.min(100, (this.currentLoadWatts / this.effectiveCapacityWatts) * 100)
        : 0;
    const lightDimFactor = this.isBlackout ? 0 : this.activeEvent === 'brownout' ? 0.55 : 1.0;

    return {
      fuel: this.fuel,
      maxFuel: this.maxFuel,
      fuelPercent: (this.fuel / this.maxFuel) * 100,
      loadWatts: this.currentLoadWatts,
      capacityWatts: this.effectiveCapacityWatts,
      loadPercent,
      isBlackout: this.isBlackout,
      activeEvent: this.activeEvent,
      eventTimeRemaining: this.eventTimeRemaining,
      shedCountLastTick: this.shedCountLastTick,
      lightDimFactor,
    };
  }

  private forceBlackout(): void {
    this.fuel = 0;
    this.isBlackout = true;
    this.activeEvent = 'none';
    this.eventTimeRemaining = 0;
    this.currentLoadWatts = 0;
    this.effectiveCapacityWatts = 0;
    for (const consumer of this.consumers.values()) {
      consumer.active = false;
      consumer.requestedOn = false;
    }
  }
}
