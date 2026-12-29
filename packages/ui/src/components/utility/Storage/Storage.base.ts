/**
 * THE CONTRACT BOTH RENDERERS HONOUR (see `Button.base.ts`).
 *
 * No MUI and no react-native here: this file ships in both declaration
 * outputs.
 */

/**
 * A synchronous key-value store, the shape `localStorage` has.
 *
 * Synchronous on purpose: a screen reads what it kept in a `useState`
 * initializer, at mount, before its first paint, as it does with
 * `localStorage` on the web. A native host binds a store that can answer at
 * once (an MMKV instance, or a map it filled before mounting).
 */
export interface UiStorage {
  /** The value kept under `key`, or `null` when there is none or the store refuses. */
  getItem(key: string): string | null;
  /** Keeps `value` under `key`; does nothing when the store refuses (private mode, a full quota). */
  setItem(key: string, value: string): void;
  /** Forgets `key`; does nothing when the store refuses. */
  removeItem(key: string): void;
  /**
   * How a bound store tells of its own changes to `key`, when it can (MMKV's
   * listener): `onChange` gets the value kept, or `null` once there is none, and
   * the function returned ends it. Leave it out and `useStorage` tells of the
   * writes made through it.
   */
  subscribe?(key: string, onChange: StorageListener): () => void;
}

/** What `subscribe` calls: the value written under the key, or `null` once it is forgotten. */
export type StorageListener = (value: string | null) => void;

/** The store `useStorage` returns: a {@link UiStorage} that can always be followed. */
export interface FollowedStorage extends UiStorage {
  /**
   * Calls `onChange` after each write of `key`, and returns the function that
   * ends it. A value the store refused is told too, so a screen can go on with
   * the choice until it reloads. The listener of a key is React's
   * `useSyncExternalStore` one as well.
   */
  subscribe(key: string, onChange: StorageListener): () => void;
}

/**
 * `target` behind a guard: a call that throws (a browser in private mode, a
 * full quota, a store that is not there) reads `null` and writes nothing, so
 * a screen never needs its own try/catch. `target` is read on every call, so a
 * store that appears or goes away later is met as it is then. It tells its
 * listeners of every write made through it; `elsewhere` adds the ones made
 * where it cannot see (another tab).
 */
export function guardStorage(target: () => UiStorage | null | undefined, elsewhere?: FollowedStorage['subscribe']): FollowedStorage {
  const listeners = new Set<{ key: string; onChange: StorageListener }>();
  const tell = (key: string, value: string | null) =>
    listeners.forEach((listener) => {
      if (listener.key === key) listener.onChange(value);
    });
  return {
    getItem: (key) => {
      try {
        return target()?.getItem(key) ?? null;
      } catch {
        return null;
      }
    },
    setItem: (key, value) => {
      try {
        target()?.setItem(key, value);
      } catch {
        // Refused: nothing is kept, as the contract says.
      }
      tell(key, value);
    },
    removeItem: (key) => {
      try {
        target()?.removeItem(key);
      } catch {
        // Refused: nothing is forgotten, as the contract says.
      }
      tell(key, null);
    },
    subscribe: (key, onChange) => {
      try {
        const end = target()?.subscribe?.(key, onChange);
        if (end) return end;
      } catch {
        // Refused: the writes made here are still told, below.
      }
      const listener = { key, onChange };
      listeners.add(listener);
      const endElsewhere = elsewhere?.(key, onChange);
      return () => {
        listeners.delete(listener);
        endElsewhere?.();
      };
    },
  };
}

/** A store that lives as long as the process: the native default when the host binds none. */
export function memoryStorage(): UiStorage {
  const kept = new Map<string, string>();
  return {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => {
      kept.set(key, String(value));
    },
    removeItem: (key) => {
      kept.delete(key);
    },
  };
}
