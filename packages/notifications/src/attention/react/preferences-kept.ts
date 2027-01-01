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
 * It may refuse in SILENCE, as `UiStorage` allows. So a choice is held in
 * memory until the store is seen to hold something else than it did before the
 * choice: our write, or a newer one. Either is then the store's own word.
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
  // Chosen while the store was loading: the choices alone, and the settings they made.
  let early: { readonly patch: object; readonly whole: string } | null = null;
  // Shown in place of `instead`, for as long as the store still holds that.
  // `owed` is a late answer with the early choices over it, not stored yet.
  let held: { readonly value: string; readonly instead: string | null; readonly owed: boolean } | null = null;

  /** What to show while the store holds `raw`. Once it has loaded, the early choices are settled. */
  const shownOver = (raw: string | null): string | null => {
    if (early !== null) {
      const value = raw === null ? early.whole : over(raw, early.patch);
      if (loading()) return value;
      early = null;
      held = { value, instead: raw, owed: true };
    }
    if (held?.instead !== raw) held = null;
    return held === null ? raw : held.value;
  };

  /** Writes nothing: React reads while it renders, where telling other readers is not allowed. */
  const read = (): string | null => {
    let raw: string | null;
    try {
      raw = storage.getItem(key) ?? null;
    } catch {
      // Not a word from the store, so nothing is settled by it.
      return early?.whole ?? held?.value ?? null;
    }
    return shownOver(raw);
  };

  const keep = (next: string): void => {
    // Before the write: a store that tells at once is read while it tells.
    held = { value: next, instead: get(storage, key), owed: false };
    try {
      storage.setItem(key, next);
    } catch {
      // Refused: it stays held.
    }
    // Seen now, or a later write of the old value would pass for a refusal.
    read();
  };

  /** Stores a late answer with the early choices over it, once the store has loaded. */
  const settle = (): void => {
    read();
    if (held?.owed === true) keep(held.value);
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
