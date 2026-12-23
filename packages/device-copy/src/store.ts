/**
 * The device's storage, behind the few calls a copy makes: one
 * copy and one "last in touch" instant per key, and the blobs the copy names
 * (photos, a logo — whatever the host keeps beside its document), keyed by a
 * content-unique key so a new blob is a new key.
 */

/** What a device copy is kept in. */
export interface CopyStore<C> {
  loadCopy(key: string): Promise<C | null>;
  saveCopy(key: string, copy: C): Promise<void>;
  /** When the device was last in touch, kept across a power cut. */
  loadTouch(key: string): Promise<number | null>;
  saveTouch(key: string, at: number): Promise<void>;
  blob(key: string): Promise<Blob | null>;
  saveBlob(key: string, blob: Blob): Promise<void>;
  /** Delete every blob whose key is not in `keep`. */
  pruneBlobs(keep: ReadonlySet<string>): Promise<void>;
}

/** The same calls over three maps, for tests and for a device whose storage is unavailable. */
export function memoryCopyStore<C>(): CopyStore<C> {
  const copies = new Map<string, C>();
  const blobs = new Map<string, Blob>();
  const touches = new Map<string, number>();
  return {
    loadCopy: async (key) => copies.get(key) ?? null,
    saveCopy: async (key, copy) => {
      copies.set(key, copy);
    },
    loadTouch: async (key) => touches.get(key) ?? null,
    saveTouch: async (key, at) => {
      touches.set(key, at);
    },
    blob: async (key) => blobs.get(key) ?? null,
    saveBlob: async (key, blob) => {
      blobs.set(key, blob);
    },
    pruneBlobs: async (keep) => {
      [...blobs.keys()].filter((key) => !keep.has(key)).forEach((key) => blobs.delete(key));
    },
  };
}

/**
 * A store that reads an empty, corrupt or unreadable database as EMPTY instead
 * of failing: a record that is not a copy (`isCopy` says no — a shape from an
 * older release, garbage), a touch that is not a finite number, or a read that
 * throws all come back `null`, so the next good sync simply writes over them.
 * Writes are passed through and still fail loudly: a copy that could not be
 * written must not look written.
 */
export function recovering<C>(store: CopyStore<C>, isCopy: (raw: unknown) => raw is C): CopyStore<C> {
  return {
    ...store,
    loadCopy: async (key) => {
      const raw: unknown = await store.loadCopy(key).catch(() => null);
      return isCopy(raw) ? raw : null;
    },
    loadTouch: async (key) => {
      const raw: unknown = await store.loadTouch(key).catch(() => null);
      return typeof raw === "number" && Number.isFinite(raw) ? raw : null;
    },
    blob: async (key) => {
      const raw: unknown = await store.blob(key).catch(() => null);
      return raw instanceof Blob ? raw : null;
    },
  };
}
