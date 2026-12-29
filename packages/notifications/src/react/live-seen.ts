/**
 * What the reader has already been shown, so the bell can say NEW rather than
 * merely PRESENT.
 *
 * A live activity is unlike an inbox row in the one way that matters here: it
 * stays on the panel for as long as the thing is happening, so its presence
 * cannot mean "you have not seen this". A pedido that has been `Preparo` for
 * ten minutes is still live and still worth counting, but nothing has happened
 * — and a badge that shouts for a subject the reader has already looked at is a
 * badge people stop reading.
 *
 * So presence and novelty are answered separately: the COUNT comes from how
 * many are live, and the TONE comes from this. The panel writes it — being on
 * screen is what seen means — and the bell reads it.
 *
 * ## Per subject, not one watermark
 *
 * A single "newest instant already seen" is smaller and was the first cut, and
 * it is wrong in a way that shows up in normal use: a pedido placed ten minutes
 * ago but only now reaching the client arrives with an `updatedAt` BEHIND the
 * watermark, and would be silently marked as already seen. The reader has never
 * laid eyes on it. Keyed by subject, an id that has not been recorded is new
 * whatever its clock says.
 *
 * Bounded by pruning rather than by expiry: every write keeps only the subjects
 * that are live at that moment, so the record can never outgrow the number of
 * things happening at once. A subject that finishes and later comes back is
 * news again, which is correct — it is a different occurrence.
 */
import type { UiStorage } from '@12-apps/ui/utility/Storage';

import type { LiveActivity } from '../live';

const STORAGE_KEY = '12a.notifications.live-seen';

/** id -> the `updatedAt` that was on screen. */
type SeenMap = Readonly<Record<string, string>>;

const EMPTY: SeenMap = {};

/** ms since epoch, or `null` for an absent or unparseable stamp. */
function instant(iso: string | undefined): number | null {
  if (iso === undefined) return null;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

/**
 * What the store holds, or nothing.
 *
 * `useStorage`'s store never throws: one that is absent or refuses (a server
 * render, a browser set to block site data) reads as empty, and forgetting
 * degrades in the safe direction: towards saying something is happening. The
 * `try` is for the VALUE, which anybody can have written.
 */
function readStored(storage: UiStorage): SeenMap {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return EMPTY;
    // Anything can be in storage — another version of this package, or a person
    // with the devtools open. Keep only what has the shape this reads.
    const clean: Record<string, string> = {};
    for (const [id, value] of Object.entries(parsed)) {
      if (typeof value === 'string') clean[id] = value;
    }
    return clean;
  } catch {
    return EMPTY;
  }
}

export interface LiveSeenStore {
  /** What has been shown, keyed by subject id, as `storage` keeps it. */
  read: (storage: UiStorage) => SeenMap;
  /** Record that exactly these are on screen now, forgetting subjects that are not. */
  mark: (activities: readonly LiveActivity[], storage: UiStorage) => void;
  subscribe: (listener: () => void) => () => void;
}

/**
 * The storage is an ARGUMENT, not taken at creation: a host binds its own
 * through `StorageProvider`, which only a component under it can read, and the
 * factory builds this before any component exists.
 */
export function createLiveSeenStore(): LiveSeenStore {
  // Mirrored in memory as well as in storage: `useSyncExternalStore` compares
  // snapshots by IDENTITY and calls `read` on every render, so parsing storage
  // there would hand it a fresh object each time and re-render for ever.
  const mirrors = new WeakMap<UiStorage, SeenMap>();
  const listeners = new Set<() => void>();

  const read = (storage: UiStorage): SeenMap => {
    const mirrored = mirrors.get(storage);
    if (mirrored) return mirrored;
    const stored = readStored(storage);
    mirrors.set(storage, stored);
    return stored;
  };

  return {
    read,
    mark: (activities, storage) => {
      const current = read(storage);
      const next: Record<string, string> = {};
      for (const activity of activities) next[activity.id] = activity.updatedAt;
      // Identity is the snapshot, so an unchanged map must not become a new
      // object — see `read` above.
      const ids = Object.keys(next);
      const same =
        ids.length === Object.keys(current).length &&
        ids.every((id) => current[id] === next[id]);
      if (same) return;
      mirrors.set(storage, next);
      storage.setItem(STORAGE_KEY, JSON.stringify(next));
      for (const listener of listeners) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/**
 * Whether any of these has moved, or arrived, since the reader last looked.
 *
 * An id with nothing recorded is new — that is the case the per-subject record
 * exists for. An unparseable stamp is treated as new too: the alternative is
 * silently never alerting for a host whose clock format this does not read.
 */
export function hasUnseenActivity(
  activities: readonly LiveActivity[],
  seen: SeenMap,
): boolean {
  return activities.some((activity) => {
    const shown = instant(seen[activity.id]);
    if (shown === null) return true;
    const now = instant(activity.updatedAt);
    return now === null || now > shown;
  });
}
