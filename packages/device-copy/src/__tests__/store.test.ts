import { describe, expect, it } from "vitest";

import { indexedDbCopyStore, memoryCopyStore, recovering, syncCopy, type Copy, type CopyStore } from "../index";
import { fakeIndexedDb } from "./fake-indexeddb";

/**
 * The device's storage: the IndexedDB layout a host names, and a
 * store that recovers from an empty or corrupt database instead of wedging.
 */

interface Doc {
  generatedAt?: string;
  title: string;
}

type DocCopy = Copy<Doc>;

const DEVICE = Date.parse("2026-10-16T18:50:00.000Z");
const isDocCopy = (raw: unknown): raw is DocCopy =>
  typeof raw === "object" &&
  raw !== null &&
  typeof (raw as DocCopy).title === "string" &&
  typeof (raw as DocCopy).mark?.deviceAt === "number";

describe("indexedDbCopyStore", () => {
  it("keeps copies, touches and blobs under the database and store names the host gives", async () => {
    const idb = fakeIndexedDb();
    const store = indexedDbCopyStore<DocCopy>({ name: "board", blobs: "photos", factory: idb.factory });
    const copy: DocCopy = { title: "t", mark: { deviceAt: DEVICE, skewMs: 0 } };
    await store.saveCopy("bar", copy);
    await store.saveTouch("bar", DEVICE + 1);
    await store.saveBlob("p/1.jpg", new Blob(["x"]));

    expect(await store.loadCopy("bar")).toEqual(copy);
    expect(await store.loadTouch("bar")).toBe(DEVICE + 1);
    expect(await store.blob("p/1.jpg")).not.toBeNull();
    // The layout an existing device already holds: copies and `<key>#touch`
    // side by side, blobs in their own store.
    expect(idb.dump("board")).toEqual({
      copies: { bar: copy, "bar#touch": DEVICE + 1 },
      photos: { "p/1.jpg": expect.any(Blob) },
    });
  });

  it("reads an empty database as no copy, no touch and no blob", async () => {
    const store = indexedDbCopyStore<DocCopy>({ name: "board", factory: fakeIndexedDb().factory });
    expect(await store.loadCopy("bar")).toBeNull();
    expect(await store.loadTouch("bar")).toBeNull();
    expect(await store.blob("nope")).toBeNull();
  });

  it("prunes every blob not kept", async () => {
    const store = indexedDbCopyStore<DocCopy>({ name: "board", factory: fakeIndexedDb().factory });
    await store.saveBlob("a", new Blob(["a"]));
    await store.saveBlob("b", new Blob(["b"]));
    await store.pruneBlobs(new Set(["a"]));
    expect(await store.blob("a")).not.toBeNull();
    expect(await store.blob("b")).toBeNull();
  });
});

describe("recovering — an empty or corrupt store never wedges the copy", () => {
  it("reads a record of the wrong shape as no copy, and the next sync replaces it", async () => {
    const raw = memoryCopyStore<DocCopy>();
    await raw.saveCopy("bar", { garbage: true } as unknown as DocCopy);
    const store = recovering(raw, isDocCopy);
    expect(await store.loadCopy("bar")).toBeNull();

    const { fresh, copy } = await syncCopy<Doc>({
      key: "bar",
      read: { generatedAt: "2026-10-16T19:00:00.000Z", title: "t" },
      deviceAt: DEVICE,
      store,
      generatedAt: (d) => d.generatedAt,
    });
    expect(fresh).toBe(true);
    expect(await store.loadCopy("bar")).toEqual(copy);
  });

  it("reads a store that throws as empty: no copy, no touch, no blob", async () => {
    const broken: CopyStore<DocCopy> = {
      ...memoryCopyStore<DocCopy>(),
      loadCopy: () => Promise.reject(new Error("DataError")),
      loadTouch: () => Promise.reject(new Error("DataError")),
      blob: () => Promise.reject(new Error("DataError")),
    };
    const store = recovering(broken, isDocCopy);
    expect(await store.loadCopy("bar")).toBeNull();
    expect(await store.loadTouch("bar")).toBeNull();
    expect(await store.blob("a")).toBeNull();
  });

  it("reads a touch that is not a finite number as no touch", async () => {
    const raw = memoryCopyStore<DocCopy>();
    await raw.saveTouch("bar", Number.NaN);
    expect(await recovering(raw, isDocCopy).loadTouch("bar")).toBeNull();
  });

  it("passes a good copy through untouched, and still fails a write loudly", async () => {
    const raw = memoryCopyStore<DocCopy>();
    const copy: DocCopy = { title: "t", mark: { deviceAt: DEVICE, skewMs: 0 } };
    await raw.saveCopy("bar", copy);
    expect(await recovering(raw, isDocCopy).loadCopy("bar")).toEqual(copy);

    const full = recovering({ ...raw, saveCopy: () => Promise.reject(new Error("QuotaExceededError")) }, isDocCopy);
    await expect(full.saveCopy("bar", copy)).rejects.toThrow("QuotaExceededError");
  });
});
