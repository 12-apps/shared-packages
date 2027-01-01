/**
 * The raw settings, as a store keeps them, and what stands in while it does not.
 */
import type { UiStorage } from '@12-apps/ui/utility/Storage';

/** What the settings ask of a store: `@12-apps/ui`'s, less the forgetting. */
export type PreferencesStorage = Pick<UiStorage, 'getItem' | 'setItem' | 'subscribe'>;

interface KeptPreferences {
  /** The settings as JSON, or `null` when nothing was ever chosen. */
  read(): string | null;
  /** Keeps `next`; `patch` is the part of it the person has just chosen. */
  write(next: string, patch: object): void;
  subscribe(listener: () => void): () => void;
}

function get(storage: PreferencesStorage, key: string): string | null {
  try {
    return storage.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/**
 * The device's own store. What it refuses (a full quota, blocked site data)
 * wins over whatever it still holds, for this page, and just does not outlive
 * the tab.
 */
export function keptOnDevice(storage: PreferencesStorage, key: string): KeptPreferences {
  let unsaved: string | null = null;
  return {
    read: () => unsaved ?? get(storage, key),
    write(next) {
      try {
        storage.setItem(key, next);
        unsaved = null;
      } catch {
        unsaved = next;
      }
    },
    subscribe: (listener) => storage.subscribe?.(key, listener) ?? (() => undefined),
  };
}

/**
 * A store the HOST hands in. It differs from the device's own in two ways.
 *
 * It may refuse in SILENCE, as `UiStorage` allows, so a write is read back: one
 * that changed nothing is held in memory, as the device's own refused write is.
 *
 * It may still be LOADING: a map the host fills from the disk after the first
 * paint. `null` alone does not say so, it means empty, and the newest write
 * stays whoever made it. Only `loading` says so. What the person chose while it
 * was true is laid over the store's answer, once, an empty answer included;
 * from then on this is a store like any other.
 *
 * `over` lays a patch on the kept JSON.
 */
export function keptByHost(
  storage: PreferencesStorage,
  key: string,
  over: (raw: string, patch: object) => string,
  loading: () => boolean,
): KeptPreferences {
  let unsaved: string | null = null;
  // Chosen while the store was loading: the choices alone, and the settings they made.
  let early: { readonly patch: object; readonly whole: string } | null = null;

  const read = (): string | null => {
    const raw = get(storage, key);
    if (early === null) return unsaved ?? raw;
    const { patch, whole } = early;
    // Loaded, and holding just what was chosen: nothing is left to lay over it.
    if (raw === whole && !loading()) early = null;
    return raw === null ? whole : over(raw, patch);
  };

  const keep = (next: string): void => {
    const before = get(storage, key);
    // Before the write: a store that tells at once is read while it tells.
    unsaved = next;
    try {
      storage.setItem(key, next);
    } catch {
      return;
    }
    // Still what it was: refused in silence. Anything else is the store's own
    // word, be it ours or what another reader wrote as it was told of ours.
    if (next === before || get(storage, key) !== before) unsaved = null;
  };

  /** Puts the early choices and the answer together in the store, once it has loaded. */
  const settle = (): void => {
    if (early === null || loading()) return;
    const { patch, whole } = early;
    const raw = get(storage, key);
    early = null;
    keep(raw === null ? whole : over(raw, patch));
  };

  return {
    read,
    write(next, patch) {
      early = loading() ? { patch: { ...early?.patch, ...patch }, whole: next } : null;
      keep(next);
    },
    subscribe(listener) {
      settle();
      const end = storage.subscribe?.(key, () => {
        settle();
        listener();
      });
      return () => end?.();
    },
  };
}
