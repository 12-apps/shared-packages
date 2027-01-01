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

/** A host's store: a map that answers at once and tells its readers; `land` is somebody else's write. */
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

/**
 * A host's store that is empty until the disk `answer`s, with a value or with
 * none, and that says so. Before that it takes writes, unless `deaf`.
 */
export function lateStore({ deaf = false } = {}) {
  const store = hostStore();
  const disk = { loading: true };
  const storage: UiStorage = {
    ...store.storage,
    setItem: (key, value) => {
      if (!(deaf && disk.loading)) store.storage.setItem(key, value);
    },
  };
  const answer = (key: string, value: string | null): void => {
    disk.loading = false;
    if (value !== null) return store.land(key, value);
    store.kept.delete(key);
    for (const reader of [...store.readers]) reader(null);
  };
  return { ...store, storage, answer, storageLoading: () => disk.loading };
}

/** Two tabs over one store: each hears what the OTHER one writes, as in a browser. */
export function twoTabs() {
  const kept = new Map<string, string>();
  const readers = new Set<{ tab: number; onChange: (value: string | null) => void }>();
  const tab = (own: number): UiStorage => ({
    getItem: (key) => kept.get(key) ?? null,
    setItem(key, value) {
      kept.set(key, value);
      for (const reader of [...readers]) if (reader.tab !== own) reader.onChange(value);
    },
    removeItem: (key) => void kept.delete(key),
    subscribe(_key, onChange) {
      const reader = { tab: own, onChange };
      readers.add(reader);
      return () => void readers.delete(reader);
    },
  });
  return { kept, tabs: [tab(1), tab(2)] as const };
}
