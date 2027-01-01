/**
 * The attention button's settings, kept PER DEVICE.
 *
 * The counter tablet beeps and the waiter's own phone does not, and the push
 * subscription each of them holds is already per device — so the choices ride
 * the device too. Stored under a key the host names, in the browser's
 * `localStorage` or the store a host hands in, read
 * through `useSyncExternalStore` so every mounted control agrees at once.
 *
 * Storage can THROW (a private window, blocked site data) or come back empty;
 * every access is wrapped, and the defaults stand in.
 */
import { useSyncExternalStore } from 'react';

import type { UiStorage } from '@12-apps/ui/utility/Storage';

import type { AttentionChannelLevel } from '../core';

import { keptByHost, keptOnDevice } from './preferences-kept';
import { deviceStorage } from './preferences-storage';

/** Where the button was dragged to: a side, and a height as a share of the screen. */
export interface AttentionDockPosition {
  readonly side: 'left' | 'right';
  /** 0 = the top of the screen, 1 = the bottom. */
  readonly y: number;
  /**
   * Set only where the reader let the folded tab go AWAY from an edge: how far
   * across, as a share of the screen (0 = the left edge, 1 = the right). Absent,
   * it is flush with `side`.
   */
  readonly x?: number;
}

export interface AttentionPreferences {
  readonly sound: AttentionChannelLevel;
  readonly vibration: AttentionChannelLevel;
  readonly push: AttentionChannelLevel;
  /** `null` until the reader drags the button somewhere. */
  readonly dock: AttentionDockPosition | null;
  /**
   * Where the reader dragged the FOLDED tab — its own key, so a spot the open
   * button was dragged to before the tab could move is never read as the tab's.
   * Absent or `null` until the tab is dragged.
   */
  readonly tab?: AttentionDockPosition | null;
}

export interface AttentionPreferencesStore {
  read(): AttentionPreferences;
  /** What a device that never chose reads — the server's snapshot, so hydration matches. */
  readDefaults(): AttentionPreferences;
  write(patch: Partial<AttentionPreferences>): void;
  subscribe(listener: () => void): () => void;
}

const LEVELS: readonly AttentionChannelLevel[] = ['off', 'late', 'all'];

const FALLBACK: AttentionPreferences = {
  sound: 'off',
  vibration: 'off',
  push: 'off',
  dock: null,
};

function levelOr(value: unknown, fallback: AttentionChannelLevel): AttentionChannelLevel {
  return typeof value === 'string' && (LEVELS as readonly string[]).includes(value)
    ? (value as AttentionChannelLevel)
    : fallback;
}

function dockOr(value: unknown): AttentionDockPosition | null {
  if (typeof value !== 'object' || value === null) return null;
  const { side, y, x } = value as { side?: unknown; y?: unknown; x?: unknown };
  if ((side !== 'left' && side !== 'right') || typeof y !== 'number' || !Number.isFinite(y)) return null;
  const share = (n: number): number => Math.min(1, Math.max(0, n));
  return typeof x === 'number' && Number.isFinite(x) ? { side, y: share(y), x: share(x) } : { side, y: share(y) };
}

function tabOr(value: unknown): { readonly tab?: AttentionDockPosition } {
  const tab = dockOr(value);
  return tab === null ? {} : { tab };
}

function parse(raw: string | null, defaults: AttentionPreferences): AttentionPreferences {
  if (raw === null) return defaults;
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    return {
      sound: levelOr(value.sound, defaults.sound),
      vibration: levelOr(value.vibration, defaults.vibration),
      push: levelOr(value.push, defaults.push),
      dock: dockOr(value.dock),
      // Only once the tab was dragged: a device that never did reads what it always read.
      ...tabOr(value.tab),
    };
  } catch {
    return defaults;
  }
}

/**
 * One store per key. `defaults` is what a device that never chose reads —
 * the host's call, since an adopter might want the counter tablet to ring out
 * of the box.
 *
 * `storage` is where the settings are kept, for a host with a store of its own
 * (an MMKV instance): `@12-apps/ui`'s `UiStorage`, handed in here because this
 * runs before any component could read a `StorageProvider`. A browser needs
 * none: it keeps them in `localStorage`. ON A PHONE, WITHOUT IT, THE SETTINGS
 * AND THE BUTTON'S SPOT ARE FORGOTTEN WHEN THE APP CLOSES. A key that reads
 * `null` is empty, and the newest write stays, whoever made it.
 *
 * `storageLoading` is for a `storage` that answers late (a map filled from the
 * disk after the first paint): `true` until it holds what the disk held. The
 * defaults show meanwhile, and what the person chooses then is laid over the
 * answer, once. By the time the store tells of its answer through its own
 * `subscribe`, an empty one too, this must say `false`. Without it, a late
 * answer replaces what was chosen before it. Such a store wants one settings
 * store per key, and one listener kept (a mounted attention host is one) until
 * it has answered: an answer that nobody heard or read is not known, so the
 * choice is laid over the next write too.
 */
export function createAttentionPreferences(options: {
  readonly storageKey: string;
  readonly defaults?: Partial<Omit<AttentionPreferences, 'dock' | 'tab'>>;
  readonly storage?: UiStorage;
  readonly storageLoading?: () => boolean;
}): AttentionPreferencesStore {
  const { storage, storageKey, storageLoading = () => false } = options;
  const defaults: AttentionPreferences = {
    ...FALLBACK,
    ...options.defaults,
    dock: null,
  };
  const over = (raw: string, patch: object): string => JSON.stringify({ ...parse(raw, defaults), ...patch });
  const kept =
    storage === undefined
      ? keptOnDevice(deviceStorage, storageKey)
      : keptByHost(storage, storageKey, over, storageLoading);
  const listeners = new Set<() => void>();
  let cachedRaw: string | null | undefined;
  let cached: AttentionPreferences = defaults;

  const read = (): AttentionPreferences => {
    const raw = kept.read();
    // The same object while nothing changed, or `useSyncExternalStore` loops.
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cached = parse(raw, defaults);
    }
    return cached;
  };

  return {
    read,
    readDefaults: () => defaults,
    write(patch) {
      kept.write(JSON.stringify({ ...read(), ...patch }), patch);
      for (const listener of listeners) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      const end = kept.subscribe(listener);
      return () => {
        listeners.delete(listener);
        end();
      };
    },
  };
}

export function useAttentionPreferences(store: AttentionPreferencesStore): AttentionPreferences {
  return useSyncExternalStore(store.subscribe, store.read, store.readDefaults);
}
