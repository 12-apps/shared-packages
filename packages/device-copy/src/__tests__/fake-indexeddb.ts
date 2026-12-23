/**
 * The few IndexedDB calls the device store makes, over plain maps — enough to
 * prove the layout a device already holds, without a browser. Requests resolve
 * on a microtask, after the caller has attached its handlers, as real ones do.
 */

type Stores = Map<string, Map<IDBValidKey, unknown>>;

interface FakeRequest<T> {
  result: T;
  error: DOMException | null;
  onsuccess: ((this: unknown) => void) | null;
  onerror: ((this: unknown) => void) | null;
  onupgradeneeded?: ((this: unknown) => void) | null;
}

function settle<T>(produce: () => T): FakeRequest<T> {
  const req: FakeRequest<T> = { result: undefined as T, error: null, onsuccess: null, onerror: null };
  queueMicrotask(() => {
    req.result = produce();
    req.onsuccess?.call(req);
  });
  return req;
}

function objectStore(rows: Map<IDBValidKey, unknown>) {
  return {
    get: (key: IDBValidKey) => settle(() => rows.get(key)),
    put: (value: unknown, key: IDBValidKey) =>
      settle(() => {
        rows.set(key, value);
        return key;
      }),
    delete: (key: IDBValidKey) =>
      settle(() => {
        rows.delete(key);
        return undefined;
      }),
    getAllKeys: () => settle(() => [...rows.keys()]),
  };
}

function database(stores: Stores) {
  return {
    createObjectStore: (name: string) => {
      stores.set(name, new Map());
    },
    transaction: (name: string) => ({
      objectStore: () => {
        const rows = stores.get(name);
        if (!rows) throw new DOMException(`no store ${name}`, "NotFoundError");
        return objectStore(rows);
      },
    }),
    close: () => undefined,
  };
}

export function fakeIndexedDb() {
  const dbs = new Map<string, { version: number; stores: Stores }>();
  const factory = {
    open: (name: string, version = 1) => {
      const existing = dbs.get(name);
      const held = existing ?? { version: 0, stores: new Map() };
      dbs.set(name, held);
      const db = database(held.stores);
      const req: FakeRequest<ReturnType<typeof database>> = {
        result: db,
        error: null,
        onsuccess: null,
        onerror: null,
        onupgradeneeded: null,
      };
      queueMicrotask(() => {
        if (held.version < version) {
          held.version = version;
          req.onupgradeneeded?.call(req);
        }
        req.onsuccess?.call(req);
      });
      return req;
    },
  } as unknown as IDBFactory;
  return {
    factory,
    /** Every store of one database, as plain objects. */
    dump: (name: string): Record<string, Record<string, unknown>> =>
      Object.fromEntries(
        [...(dbs.get(name)?.stores ?? new Map<string, Map<IDBValidKey, unknown>>()).entries()].map(
          ([store, rows]) => [store, Object.fromEntries([...rows.entries()].map(([k, v]) => [String(k), v]))],
        ),
      ),
  };
}
