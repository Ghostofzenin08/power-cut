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
    title: 'MEMO #01 — Grid Overflow Protocol',
    body: 'Maintenance: When demand exceeds generator wattage, the Security Terminal sheds first, then Room Lights, then Door Seals. Keep unused rooms dark.',
    x: 2.8,
    y: 0.96,
    z: 2.2,
  },
  {
    id: 'memo_stalker',
    title: 'MEMO #02 — Specimen 04 ("Stalker")',
    body: 'Incident Log: Specimen 04 locks rigid under any direct light. Sustained illumination (~5.5s) forces a temporary retreat.',
    x: -5.2,
    y: 0.96,
    z: -4.6,
  },
  {
    id: 'memo_mimic',
    title: 'MEMO #03 — Storage Crate Discrepancy',
    body: 'Inventory Note: One reinforced crate in the West Wing is NOT hardware. It only moves when unobserved AND unlit—never turn your back on it in the dark.',
    x: -12.2,
    y: 1.24,
    z: -8.3,
  },
  {
    id: 'memo_eater',
    title: 'MEMO #04 — Bio-Siphon Anomaly',
    body: 'Power Log: Floating siphons drain fuel rapidly from lit ceiling fixtures. Lure them away with your narrow flashlight beam or seal them behind steel doors.',
    x: 2.8,
    y: 0.94,
    z: -11.4,
  },
];

export function createMemosForNight(nightNumber: number): IncidentMemoDef[] {
  const count = Math.min(FACILITY_MEMOS.length, nightNumber + 1);
  return FACILITY_MEMOS.slice(0, count).map((m) => ({ ...m, read: false }));
}
