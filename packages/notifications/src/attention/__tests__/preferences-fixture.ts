/** Stores and stored values the preferences suites share, in a browser and on a phone. */
import type { UiStorage } from '@12-apps/ui/utility/Storage';

/** Written by the code on main before the store could be handed in, with the button and the tab dragged. */
export const FROM_MAIN =
  '{"sound":"all","vibration":"off","push":"off","dock":{"side":"left","y":0.25},"tab":{"side":"right","y":0.3}}';

export const AS_READ = {
  sound: 'all',
  vibration: 'off',
  push: 'off',
  dock: { side: 'left', y: 0.25 },
  tab: { side: 'right', y: 0.3 },
};

/** A host's store: a map that tells its readers, and that `land`s what the disk held. */
export function hostStore(initial: Record<string, string> = {}) {
  const kept = new Map(Object.entries(initial));
  const readers = new Set<(value: string | null) => void>();
  const put = (key: string, value: string): void => {
    kept.set(key, value);
    for (const reader of [...readers]) reader(value);
  };
  const storage: UiStorage = {
    getItem: (key) => kept.get(key) ?? null,
    setItem: put,
    removeItem: (key) => void kept.delete(key),
    subscribe(_key, onChange) {
      readers.add(onChange);
      return () => void readers.delete(onChange);
    },
  };
  return { storage, kept, readers, land: put };
}
