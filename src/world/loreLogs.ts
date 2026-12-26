export interface IncidentMemoDef {
  id: string;
  title: string;
  body: string;
  x: number;
  y: number;
  z: number;
  read: boolean;
}

export const FACILITY_MEMOS: readonly Omit<IncidentMemoDef, 'read'>[] = [
  {
    id: 'memo_grid',
    title: 'SHIFT LOG 01:42 — M. VANCE',
    body: 'Breaker dropped out twice on me. If you pull too many rooms on at once the terminal dies first, then the overheads, then the door locks. Kill every light behind you or the diesel runs dry before sunrise.',
    x: 2.8,
    y: 0.96,
    z: 2.2,
  },
  {
    id: 'memo_stalker',
    title: 'SHIFT LOG 02:11 — CORRIDOR B',
    body: 'It stopped dead when my torch hit its face—arm still stretched out like a statue. Then the tube overhead blinked for half a second. When it came back on, it was crouched ten feet closer and staring up at me. Do not blink.',
    x: -5.2,
    y: 0.96,
    z: -4.6,
  },
  {
    id: 'memo_mimic',
    title: 'HANDWRITTEN NOTE — WEST BAY',
    body: 'I counted two supply crates in Storage at midnight. Just checked again after my lamp flickered. There are three now, and I swear I saw pale fingers tuck back under the lid when I turned around.',
    x: -12.2,
    y: 1.24,
    z: -8.3,
  },
  {
    id: 'memo_eater',
    title: 'SHIFT LOG 03:04 — GENERATOR WING',
    body: 'Something is hanging near the ceiling ballast in the east wing—arcing white sparks straight out of the fixtures and bleeding the fuel gauge dry. It followed my pocket beam away from the breaker long enough to slam the bulkhead on it.',
    x: 2.8,
    y: 0.94,
    z: -11.4,
  },
];

export function createMemosForNight(nightNumber: number): IncidentMemoDef[] {
  const count = Math.min(FACILITY_MEMOS.length, nightNumber + 1);
  return FACILITY_MEMOS.slice(0, count).map((m) => ({ ...m, read: false }));
}
