export type AudioSettings = {
  master: number;
  music: number;
  sfx: number;
  muted: boolean;
};

const STORAGE_KEY = 'chaos-reels:audio:v1';
export const DEFAULT_AUDIO_SETTINGS: Readonly<AudioSettings> = Object.freeze({
  master: 0.8,
  music: 0.45,
  sfx: 0.8,
  muted: false
});

function level(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.round(Math.max(0, Math.min(1, value)) * 100) / 100
    : fallback;
}

function parseSettings(value: unknown, fallback: Readonly<AudioSettings>): Readonly<AudioSettings> {
  const candidate = value && typeof value === 'object' ? value as Partial<AudioSettings> : {};
  return Object.freeze({
    master: level(candidate.master, fallback.master),
    music: level(candidate.music, fallback.music),
    sfx: level(candidate.sfx, fallback.sfx),
    muted: typeof candidate.muted === 'boolean' ? candidate.muted : fallback.muted
  });
}

export function createAudioSettingsStore(getStorage: () => Pick<Storage, 'getItem' | 'setItem'> | undefined) {
  let current = DEFAULT_AUDIO_SETTINGS;
  const subscribers = new Set<(settings: Readonly<AudioSettings>) => void>();

  try {
    const encoded = getStorage()?.getItem(STORAGE_KEY);
    if (encoded) current = parseSettings(JSON.parse(encoded), current);
  } catch {
    // Audio remains usable when storage is corrupt or unavailable.
  }

  return {
    subscribe(listener: (settings: Readonly<AudioSettings>) => void) {
      subscribers.add(listener);
      listener(current);
      return () => { subscribers.delete(listener); };
    },
    update(patch: Partial<AudioSettings>) {
      current = parseSettings(patch, current);
      try {
        getStorage()?.setItem(STORAGE_KEY, JSON.stringify(current));
      } catch {
        // Keep the selected values for this page even if storage is blocked.
      }
      for (const listener of subscribers) listener(current);
    }
  };
}

const store = createAudioSettingsStore(() => typeof window === 'undefined' ? undefined : window.localStorage);

export const audioSettings = { subscribe: store.subscribe };
export const updateAudioSettings = store.update;
