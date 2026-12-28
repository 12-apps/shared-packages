import { describe, expect, it, vi } from "vitest";

import { memoryCopyStore, syncCopy, type Copy } from "../index";

/**
 * One sync of a device copy, against a memory store: blobs first,
 * then the copy, then the prune — and only a newer document is a sync.
 */

interface Doc {
  generatedAt?: string;
  items: string[];
  title: string;
}

const AT = "2026-10-16T19:00:00.000Z";
const DEVICE = Date.parse("2026-10-16T18:50:00.000Z");
const doc = (items: string[], generatedAt: string | undefined = AT, title = "t"): Doc => ({ generatedAt, items, title });

type SyncInput = Parameters<typeof syncCopy<Doc>>[0];
const blobFetcher = () => vi.fn(async (key: string) => new Blob([key]));

/** One sync of `read` into `store`, keyed "k", with the doc's items as its blobs. */
const syncInto = (store: SyncInput["store"], read: Doc, deviceAt = DEVICE, extra: Partial<SyncInput> = {}) =>
  syncCopy<Doc>({
    key: "k",
    read,
    deviceAt,
    store,
    generatedAt: (d) => d.generatedAt,
    blobKeys: (d) => d.items,
    ...extra,
  });

describe("syncCopy on an empty device", () => {
  it("downloads the blobs, writes the copy and records the skew", async () => {
    const store = memoryCopyStore<Copy<Doc>>();
    const fetchBlob = blobFetcher();
    const { copy, missing, fresh } = await syncInto(store, doc(["a", "b"]), DEVICE, { fetchBlob });
    expect(fresh).toBe(true);
    expect(fetchBlob).toHaveBeenCalledTimes(2);
    expect(missing).toEqual([]);
    expect(copy.mark).toEqual({ deviceAt: DEVICE, skewMs: 10 * 60_000 });
    expect(await store.loadCopy("k")).toEqual(copy);
    expect(await store.blob("b")).not.toBeNull();
  });

  it("works with no blobs at all", async () => {
    const store = memoryCopyStore<Copy<Doc>>();
    const result = await syncCopy<Doc>({ key: "k", read: doc([]), deviceAt: DEVICE, store, generatedAt: (d) => d.generatedAt });
    expect(result.fresh).toBe(true);
    expect((await store.loadCopy("k"))?.title).toBe("t");
  });
});

describe("newer-only replacement", () => {
  it("writes nothing for a re-served answer, and keeps the first mark", async () => {
    const store = memoryCopyStore<Copy<Doc>>();
    const fetchBlob = blobFetcher();
    const first = await syncInto(store, doc(["a"]), DEVICE, { fetchBlob });
    const again = await syncInto(store, doc(["a"]), DEVICE + 3 * 3_600_000, { fetchBlob });
    expect(again.fresh).toBe(false);
    expect(again.copy.mark).toEqual(first.copy.mark);
    expect(fetchBlob).toHaveBeenCalledTimes(1);
    expect(await store.loadCopy("k")).toEqual(first.copy);
  });

  it("never lets an older document landing late replace a newer copy", async () => {
    const store = memoryCopyStore<Copy<Doc>>();
    await syncInto(store, doc([], AT, "new"));
    const older = await syncInto(store, doc([], "2026-10-16T18:00:00.000Z", "old"), DEVICE + 60_000);
    expect(older.fresh).toBe(false);
    expect((await store.loadCopy("k"))?.title).toBe("new");
  });

  it("replaces the copy with a newer document and re-marks the clock", async () => {
    const store = memoryCopyStore<Copy<Doc>>();
    await syncInto(store, doc([], AT, "one"));
    const next = await syncInto(store, doc([], "2026-10-16T20:00:00.000Z", "two"), DEVICE + 3_600_000);
    expect(next.fresh).toBe(true);
    expect(next.copy.mark.deviceAt).toBe(DEVICE + 3_600_000);
    expect((await store.loadCopy("k"))?.title).toBe("two");
  });

  it("writes a change the host says matters under the same stamp, keeping the mark", async () => {
    const store = memoryCopyStore<Copy<Doc>>();
    const first = await syncInto(store, doc([], AT, "one"));
    const changed = (read: Doc, saved: Copy<Doc>) => read.title !== saved.title;
    const later = await syncInto(store, doc([], AT, "renamed"), DEVICE + 3_600_000, { changed });
    expect(later.fresh).toBe(true);
    expect(later.copy.title).toBe("renamed");
    expect(later.copy.mark).toEqual(first.copy.mark);
  });
});

describe("blobs", () => {
  it("never downloads one the device already holds", async () => {
    const store = memoryCopyStore<Copy<Doc>>();
    const fetchBlob = blobFetcher();
    await store.saveBlob("a", new Blob(["old"]));
    await syncInto(store, doc(["a"]), DEVICE, { fetchBlob });
    expect(fetchBlob).not.toHaveBeenCalled();
  });

  it("keeps going past a failed download and names it for the next sync", async () => {
    const store = memoryCopyStore<Copy<Doc>>();
    const fetchBlob = async (key: string): Promise<Blob> => {
      if (key === "b") throw new Error("timeout");
      return new Blob([key]);
    };
    const { missing } = await syncInto(store, doc(["a", "b"]), DEVICE, { fetchBlob });
    expect(missing).toEqual(["b"]);
    expect(await store.loadCopy("k")).not.toBeNull();
    expect(await store.blob("b")).toBeNull();
  });

  it("prunes blobs the new copy no longer names", async () => {
    const store = memoryCopyStore<Copy<Doc>>();
    await store.saveBlob("gone", new Blob(["x"]));
    await syncInto(store, doc(["a"]), DEVICE, { fetchBlob: blobFetcher() });
    expect(await store.blob("gone")).toBeNull();
    expect(await store.blob("a")).not.toBeNull();
  });

  it("downloads at most `parallel` at a time and reports progress", async () => {
    const store = memoryCopyStore<Copy<Doc>>();
    const gauge = { running: 0, peak: 0 };
    const fetchBlob = async (key: string): Promise<Blob> => {
      gauge.running += 1;
      gauge.peak = Math.max(gauge.peak, gauge.running);
      await Promise.resolve();
      await Promise.resolve();
      gauge.running -= 1;
      return new Blob([key]);
    };
    const progress: string[] = [];
    await syncInto(store, doc(Array.from({ length: 9 }, (_, i) => `b${i}`)), DEVICE, {
      fetchBlob,
      parallel: 3,
      onProgress: (done, total) => progress.push(`${done}/${total}`),
    });
    expect(gauge.peak).toBe(3);
    expect(progress[0]).toBe("0/9");
    expect(progress.at(-1)).toBe("9/9");
  });

  it("without a fetcher, writes the copy and names every absent blob missing", async () => {
    const store = memoryCopyStore<Copy<Doc>>();
    const { missing, fresh } = await syncInto(store, doc(["a"]));
    expect(fresh).toBe(true);
    expect(missing).toEqual(["a"]);
  });
});

describe("the order of a sync", () => {
  /** A memory store that records every call, by name and key. */
  function recordingStore() {
    const inner = memoryCopyStore<Copy<Doc>>();
    const calls: string[] = [];
    const store: SyncInput["store"] = {
      loadCopy: (key) => (calls.push(`loadCopy:${key}`), inner.loadCopy(key)),
      saveCopy: (key, copy) => (calls.push(`saveCopy:${key}`), inner.saveCopy(key, copy)),
      loadTouch: (key) => inner.loadTouch(key),
      saveTouch: (key, at) => inner.saveTouch(key, at),
      blob: (key) => (calls.push(`blob:${key}`), inner.blob(key)),
      saveBlob: (key, blob) => (calls.push(`saveBlob:${key}`), inner.saveBlob(key, blob)),
      pruneBlobs: (keep) => (calls.push(`pruneBlobs:${[...keep].join(",")}`), inner.pruneBlobs(keep)),
    };
    return { inner, calls, store };
  }

  it("checks the blobs, downloads them, writes the copy, and only then prunes", async () => {
    const recorder = recordingStore();
    await syncInto(recorder.store, doc(["a", "b"]), DEVICE, { fetchBlob: blobFetcher(), parallel: 1 });
    expect(recorder.calls).toEqual([
      "loadCopy:k",
      "blob:a",
      "blob:b",
      "saveBlob:a",
      "saveBlob:b",
      "saveCopy:k",
      "pruneBlobs:a,b",
    ]);
  });

  it("never prunes when the copy could not be written: the old blobs survive", async () => {
    const recorder = recordingStore();
    await recorder.inner.saveBlob("old", new Blob(["old"]));
    const failing: SyncInput["store"] = {
      ...recorder.store,
      saveCopy: () => Promise.reject(new Error("QuotaExceededError")),
    };
    await expect(syncInto(failing, doc(["a"]), DEVICE, { fetchBlob: blobFetcher() })).rejects.toThrow(
      "QuotaExceededError",
    );
    expect(recorder.calls.some((call) => call.startsWith("pruneBlobs"))).toBe(false);
    expect(await recorder.inner.blob("old")).not.toBeNull();
  });
});
