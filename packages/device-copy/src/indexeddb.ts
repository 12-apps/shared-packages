import type { CopyStore } from "./store";

/**
 * The device's IndexedDB, on the host's origin. One database per
 * host, named by the host: two object stores, one holding each key's copy
 * beside its `<key>#touch` instant (a key never holds a `#`), one holding the
 * blobs. The layout is a contract with devices that already hold a copy:
 * changing it loses that copy.
 *
 * The database is opened per call: a device writes a few times a day, and a
 * held connection would block a version change from another tab.
 */

export interface IndexedDbCopyStoreOptions {
  /** The database name — one per host. */
  name: string;
  /** The object store for copies and touches. */
  copies?: string;
  /** The object store for blobs. */
  blobs?: string;
  /** Tests hand a fake; a browser uses its global. */
  factory?: IDBFactory;
}

const VERSION = 1;

/** The touch lives beside the copy; a key never holds a `#`. */
const touchKey = (key: string): string => `${key}#touch`;

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("indexedDB request failed"));
  });
}

export function indexedDbCopyStore<C>(options: IndexedDbCopyStoreOptions): CopyStore<C> {
  const { name, copies = "copies", blobs = "blobs" } = options;
  const factory = options.factory ?? indexedDB;

  const openDb = (): Promise<IDBDatabase> => {
    const open = factory.open(name, VERSION);
    open.onupgradeneeded = () => {
      open.result.createObjectStore(copies);
      open.result.createObjectStore(blobs);
    };
    return request(open);
  };

  /** One transaction on one object store. */
  const withStore = async <T>(
    storeName: string,
    mode: IDBTransactionMode,
    run: (store: IDBObjectStore) => Promise<T>,
  ): Promise<T> => {
    const db = await openDb();
    try {
      return await run(db.transaction(storeName, mode).objectStore(storeName));
    } finally {
      db.close();
    }
  };

  const read = async <T>(storeName: string, key: string): Promise<T | null> =>
    ((await withStore(storeName, "readonly", (s) => request(s.get(key)))) as T | undefined) ?? null;

  const write = (storeName: string, key: string, value: unknown): Promise<void> =>
    withStore(storeName, "readwrite", (s) => request(s.put(value, key))).then(() => undefined);

  return {
    loadCopy: (key) => read<C>(copies, key),
    saveCopy: (key, copy) => write(copies, key, copy),
    loadTouch: (key) => read<number>(copies, touchKey(key)),
    saveTouch: (key, at) => write(copies, touchKey(key), at),
    blob: (key) => read<Blob>(blobs, key),
    saveBlob: (key, blob) => write(blobs, key, blob),
    pruneBlobs: (keep) =>
      withStore(blobs, "readwrite", async (s) => {
        const keys = (await request(s.getAllKeys())) as string[];
        await Promise.all(keys.filter((key) => !keep.has(key)).map((key) => request(s.delete(key))));
      }),
  };
}
