export type QualityPreset = 'low' | 'medium' | 'high';

export interface GameSettings {
  quality: QualityPreset;
  sensitivity: number;
  volume: number;
  subtitles: boolean;
  reducedMotion: boolean;
  flickerReduction: boolean;
  immersiveHud?: boolean;
  bodycamMode?: boolean;
  micEnabled?: boolean;
}

export const DEFAULT_SETTINGS: GameSettings = {
  quality: 'medium',
  sensitivity: 1.0,
  volume: 75,
  subtitles: true,
  reducedMotion: false,
  flickerReduction: false,
  immersiveHud: false,
  bodycamMode: true,
  micEnabled: false,
};

const STORAGE_KEY = 'power-cut-settings-v1';

export function sanitizeSettings(raw: Partial<GameSettings>): GameSettings {
  const quality: QualityPreset =
    raw.quality === 'low' || raw.quality === 'medium' || raw.quality === 'high'
      ? raw.quality
      : DEFAULT_SETTINGS.quality;
  const sensitivity =
    typeof raw.sensitivity === 'number' && Number.isFinite(raw.sensitivity)
      ? Math.max(0.4, Math.min(2.5, raw.sensitivity))
      : DEFAULT_SETTINGS.sensitivity;
  const volume =
    typeof raw.volume === 'number' && Number.isFinite(raw.volume)
      ? Math.max(0, Math.min(100, Math.round(raw.volume)))
      : DEFAULT_SETTINGS.volume;

  return {
    quality,
    sensitivity,
    volume,
    subtitles: typeof raw.subtitles === 'boolean' ? raw.subtitles : DEFAULT_SETTINGS.subtitles,
    reducedMotion:
      typeof raw.reducedMotion === 'boolean' ? raw.reducedMotion : DEFAULT_SETTINGS.reducedMotion,
    flickerReduction:
      typeof raw.flickerReduction === 'boolean'
        ? raw.flickerReduction
        : DEFAULT_SETTINGS.flickerReduction,
    immersiveHud:
      typeof raw.immersiveHud === 'boolean' ? raw.immersiveHud : Boolean(DEFAULT_SETTINGS.immersiveHud),
    bodycamMode:
      typeof raw.bodycamMode === 'boolean' ? raw.bodycamMode : Boolean(DEFAULT_SETTINGS.bodycamMode),
    micEnabled:
      typeof raw.micEnabled === 'boolean' ? raw.micEnabled : Boolean(DEFAULT_SETTINGS.micEnabled),
  };
}

export function loadSettings(): GameSettings {
  if (typeof localStorage === 'undefined') {
    return { ...DEFAULT_SETTINGS };
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return sanitizeSettings(JSON.parse(raw) as Partial<GameSettings>);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitizeSettings(settings)));
  } catch {
    // Ignore storage quota errors
  }
}
