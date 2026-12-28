import { syncMark, type SyncMark } from "./clock";
import { isNewer } from "./freshness";
import type { CopyStore } from "./store";

/**
 * One sync of a device copy, in the order a screen drawing from the copy needs:
 *
 *  1. the document has been read (the host's read, with the host's endpoint);
 *  2. every blob the document names that is not on the device yet is
 *     downloaded, `parallel` at a time — a failure is named in `missing`, is
 *     tried again at the next sync, and never blocks this one;
 *  3. the copy is written, with the clock mark of this sync;
 *  4. blobs the copy no longer names are pruned.
 *
 * Only a document NEWER than the copy (by `generatedAt`, {@link isNewer}) is a
 * sync — or one the host's `changed` says differs under the same stamp, which
 * is written but keeps the mark its stamp was read with. Anything else writes
 * nothing and returns the held copy with `fresh: false`.
 *
 * Domain-free and I/O-free: the host hands in the store, the stamp, the blob
 * keys and the blob download.
 */

/** A copy is the host's document plus the clock mark of the sync that wrote it. */
export type Copy<D> = D & { mark: SyncMark };

export interface SyncResult<C> {
  copy: C;
  /** Blobs that could not be downloaded this time. */
  missing: string[];
  /** False when the read was not newer than the copy: nothing was written. */
  fresh: boolean;
}

export const DEFAULT_PARALLEL = 4;

/** Run `work` over `items`, at most `limit` at a time. */
async function inBatches<T>(items: readonly T[], limit: number, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const lane = async (): Promise<void> => {
    while (next < items.length) {
      const item = items[next];
      next += 1;
      if (item !== undefined) await work(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane));
}

/**
 * Download every blob in `keys` the store does not hold yet, `parallel` at a
 * time; returns the keys that failed. Progress counts only the needed ones.
 */
async function downloadMissing(input: {
  keys: readonly string[];
  store: Pick<CopyStore<unknown>, "blob" | "saveBlob">;
  fetchBlob: ((key: string) => Promise<Blob>) | undefined;
  parallel: number;
  onProgress: ((done: number, total: number) => void) | undefined;
}): Promise<string[]> {
  const { keys, store, fetchBlob, parallel, onProgress } = input;
  const needed: string[] = [];
  for (const key of keys) if ((await store.blob(key)) === null) needed.push(key);
  const missing: string[] = [];
  let done = 0;
  onProgress?.(done, needed.length);
  await inBatches(needed, parallel, async (key) => {
    try {
      if (fetchBlob === undefined) throw new Error("no blob fetcher");
      await store.saveBlob(key, await fetchBlob(key));
    } catch {
      missing.push(key);
    }
    done += 1;
    onProgress?.(done, needed.length);
  });
  return missing;
}

export async function syncCopy<D extends object>(input: {
  /** Which copy: one per store, per register — the host's key. */
  key: string;
  /** The document just read, without a mark. */
  read: D;
  /** The device clock when the document arrived. */
  deviceAt: number;
  store: CopyStore<Copy<D>>;
  /** The server's `generatedAt` of a document. */
  generatedAt: (doc: D) => string | undefined;
  /** A change under the same stamp worth writing (a renamed store, a new logo). */
  changed?: (read: D, saved: Copy<D>) => boolean;
  /** The blobs a document names, kept on the device beside it. */
  blobKeys?: (doc: D) => string[];
  /** A blob download, bounded by the host. Absent: every blob not held is missing. */
  fetchBlob?: (key: string) => Promise<Blob>;
  parallel?: number;
  /** Download progress: done / total. */
  onProgress?: (done: number, total: number) => void;
}): Promise<SyncResult<Copy<D>>> {
  const { key, read, deviceAt, store, generatedAt } = input;
  const saved = await store.loadCopy(key);
  const newer = saved === null || isNewer(generatedAt(read), generatedAt(saved));
  if (!newer && !(input.changed?.(read, saved) ?? false)) return { copy: saved, missing: [], fresh: false };
  const keys = input.blobKeys?.(read) ?? [];
  const missing = await downloadMissing({
    keys,
    store,
    fetchBlob: input.fetchBlob,
    parallel: input.parallel ?? DEFAULT_PARALLEL,
    onProgress: input.onProgress,
  });
  const copy: Copy<D> = {
    ...read,
    // Only a newer document re-marks the clock: a same-stamp change keeps the
    // mark its document was read with, or the skew would be measured from an
    // old `generatedAt`.
    mark: newer ? syncMark(generatedAt(read), deviceAt) : saved.mark,
  };
  await store.saveCopy(key, copy);
  await store.pruneBlobs(new Set(keys));
  return { copy, missing, fresh: true };
}
