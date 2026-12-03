import type { BaileysAuthState, BaileysModule } from "./baileys-port";

/**
 * WHERE A LINKED SESSION'S KEYS LIVE. The host's, never the package's.
 *
 * A Baileys session is a linked device: its auth state (the account's
 * identity and Signal keys) gives whoever holds it full access to the
 * account, every chat included. The package therefore writes NOTHING itself:
 * the host passes a store, and decides where it lives and how it is sealed
 * (an encrypted column, a secrets manager, a 0600 file on the owner's
 * machine). The package never logs a value, never puts one in an error.
 *
 * Values are opaque JSON text (Baileys' `BufferJSON`); keys are
 * `creds` and `<category>-<id>`.
 */
export interface AuthStateStore {
  read(key: string): Promise<string | null>;
  write(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
  /** Remove every key of this session. Optional: without it, a logout removes only `creds`, which already unlinks it. */
  clear?(): Promise<void>;
}

/** An in-memory store: for tests, and for a session that may be lost at restart (it must pair again). */
export function createMemoryAuthStateStore(): AuthStateStore & { keys(): string[]; clear(): Promise<void> } {
  const values = new Map<string, string>();
  return {
    read: async (key) => values.get(key) ?? null,
    write: async (key, value) => {
      values.set(key, value);
    },
    remove: async (key) => {
      values.delete(key);
    },
    keys: () => [...values.keys()],
    clear: async () => {
      values.clear();
    },
  };
}

const CREDS_KEY = "creds";
const APP_STATE_SYNC_KEY = "app-state-sync-key";

/**
 * Baileys' auth state over a host store: the same recipe as Baileys' own
 * `useMultiFileAuthState`, with the store in place of the folder. A store with
 * no creds yet starts a NEW device (the session pairs); `saveCreds` must run on
 * every `creds.update`.
 */
export async function loadAuthState(
  baileys: Pick<BaileysModule<unknown>, "initAuthCreds" | "BufferJSON" | "proto">,
  store: AuthStateStore,
): Promise<{ state: BaileysAuthState; saveCreds: () => Promise<void>; isNew: boolean }> {
  const encode = (value: unknown): string => JSON.stringify(value, baileys.BufferJSON.replacer);
  const decode = (text: string | null): unknown => (text === null ? null : (JSON.parse(text, baileys.BufferJSON.reviver) as unknown));

  const stored = decode(await store.read(CREDS_KEY));
  const isNew = stored === null || typeof stored !== "object";
  const creds = isNew ? baileys.initAuthCreds() : (stored as object);
  const appStateKey = baileys.proto?.Message?.AppStateSyncKeyData;

  const state: BaileysAuthState = {
    creds,
    keys: {
      get: async (type, ids) => {
        const found: Record<string, unknown> = {};
        await Promise.all(
          ids.map(async (id) => {
            let value = decode(await store.read(`${type}-${id}`));
            if (type === APP_STATE_SYNC_KEY && value && appStateKey) value = appStateKey.fromObject(value);
            found[id] = value ?? undefined;
          }),
        );
        return found;
      },
      set: async (data) => {
        const writes = Object.entries(data).flatMap(([category, entries]) =>
          Object.entries(entries).map(([id, value]) => (value ? store.write(`${category}-${id}`, encode(value)) : store.remove(`${category}-${id}`))),
        );
        await Promise.all(writes);
      },
    },
  };
  return { state, saveCreds: () => store.write(CREDS_KEY, encode(creds)), isNew };
}

/** Forget a session's keys, after a logout: the next start pairs a NEW device. */
export async function clearAuthState(store: AuthStateStore): Promise<void> {
  if (store.clear) await store.clear();
  else await store.remove(CREDS_KEY);
}
