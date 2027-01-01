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
 * It may answer LATE: a map the host fills from the disk after the first paint
 * reads `null` until then. The defaults show meanwhile. What the person chose
 * before the answer came is laid OVER it, never the other way round, so the
 * answer brings back the other settings and takes none of the new ones. Such a
 * store tells of the answer through its `subscribe`.
 *
 * It may refuse in SILENCE, as `UiStorage` allows, so a write is read back: one
 * that changed nothing is held in memory, as the device's own refused write is.
 *
 * `over` lays a patch on the kept JSON.
 */
export function keptByHost(
  storage: PreferencesStorage,
  key: string,
  over: (raw: string, patch: object) => string,
): KeptPreferences {
  let unsaved: string | null = null;
  let written: string | null = null;
  // What was chosen while the store had not answered yet.
  let early: object | null = null;

  /** An answer that came after the person had chosen: not `null`, and not our own write. */
  const landed = (raw: string | null): raw is string => early !== null && raw !== null && raw !== written;

  const read = (): string | null => {
    const raw = get(storage, key);
    return landed(raw) ? over(raw, early ?? {}) : (unsaved ?? raw);
  };

  const keep = (next: string): void => {
    const before = get(storage, key);
    written = next;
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

  /** Puts the two together in the store, once the late answer is there. */
  const settle = (): void => {
    const raw = get(storage, key);
    if (!landed(raw)) return;
    const next = over(raw, early ?? {});
    early = null;
    keep(next);
  };

  return {
    read,
    write(next, patch) {
      const raw = get(storage, key);
      const unanswered = raw === null || (early !== null && raw === written);
      early = unanswered ? { ...early, ...patch } : null;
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
