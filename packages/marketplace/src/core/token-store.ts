import type { AdapterTokenCache, CachedToken } from "./token-cache-port";
import type { MarketplacePorts } from "./ports";

/**
 * The access tokens of every marketplace, kept in ONE store that every process
 * of the host reads (FUT-9608). A marketplace may write what a token can do
 * INTO the token (iFood: the stores that authorized the app), so two processes
 * holding two tokens disagree about what the software may do. The host binds
 * the store; the engine seals what goes into it, decides how long it stays and
 * takes turns to buy.
 */

/**
 * The host's shared store for the engine's access tokens: text by key, with a
 * lifetime (Redis, a table). A method THROWS when the store does not answer:
 * an outage read as "no token" would buy one per call.
 */
export interface MarketplaceTokenStore {
  /** The text under `key`, or null when there is none (or its time is over). */
  read(key: string): Promise<string | null>;
  /** Keep `text` under `key` for `ttlMs`. The text is already sealed. */
  write(key: string, text: string, ttlMs: number): Promise<void>;
  remove(key: string): Promise<void>;
  /**
   * Take `key` for at most `ttlMs`: true for the one caller that gets it, false
   * while another holds it. Atomic across processes. Given back with `remove`.
   */
  claim(key: string, ttlMs: number): Promise<boolean>;
}

/** What the shared cache needs of the host. */
type TokenPorts = Pick<MarketplacePorts, "secrets" | "clock" | "logger"> & { tokenStore: MarketplaceTokenStore };

/**
 * How long an expired token stays in the store. It opens nothing; an adapter
 * may read "there was one" from it (99Food then refreshes before it asks).
 */
const KEPT_AFTER_EXPIRY_MS = 24 * 60 * 60_000;
/** A purchase holds its turn at most this long, so a process that died gives it back. */
const TURN_MS = 30_000;
/** Another process buying is waited for at most this long; past it, this one buys too. */
const TURN_WAIT_MS = 5_000;
const TURN_STEP_MS = 100;

/** A stored text as the token it is, or null when it is not one. */
function tokenIn(text: string): CachedToken | null {
  const parsed = JSON.parse(text) as Partial<CachedToken> | null;
  if (typeof parsed?.token !== "string" || typeof parsed.expiresAt !== "number") return null;
  return { token: parsed.token, expiresAt: parsed.expiresAt, ...(typeof parsed.boughtAt === "number" ? { boughtAt: parsed.boughtAt } : {}) };
}

const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * The engine's token cache over the host's shared store. While the store does
 * not answer, each process goes on with the tokens it last saw, and one line
 * says so when that starts and one when it ends.
 */
export function sharedTokenCache(ports: TokenPorts): AdapterTokenCache {
  const { tokenStore: store, secrets, clock, logger } = ports;
  /** What this process last saw: read only while the store does not answer. */
  const lastSeen = new Map<string, CachedToken>();
  let down = false;

  /** Ask the store; `null` in place of an answer it did not give. */
  async function asked<T>(ask: () => Promise<T>): Promise<{ answer: T } | null> {
    try {
      const answer = await ask();
      if (down) logger.info("marketplace.tokens: the shared store answers again");
      down = false;
      return { answer };
    } catch (error) {
      if (!down) logger.error(`marketplace.tokens: the shared store does not answer, each process keeps its own tokens: ${reasonOf(error)}`);
      down = true;
      return null;
    }
  }

  function opened(key: string, text: string): CachedToken | null {
    try {
      return tokenIn(secrets.open(text));
    } catch (error) {
      // Sealed under another key, or damaged: bought again, and written over.
      logger.warn(`marketplace.tokens: the token under ${key} does not open: ${reasonOf(error)}`);
      return null;
    }
  }

  const wait = (ms: number): Promise<void> => clock.sleep?.(ms) ?? new Promise<void>((resolve) => setTimeout(resolve, ms));

  /** Wait for this process's turn on `key`. Ends without it when the store is out or the wait is over. */
  async function turn(key: string): Promise<void> {
    for (let waited = 0; waited < TURN_WAIT_MS; waited += TURN_STEP_MS) {
      const claimed = await asked(() => store.claim(key, TURN_MS));
      if (claimed === null || claimed.answer) return;
      await wait(TURN_STEP_MS);
    }
  }

  return {
    async get(key) {
      const read = await asked(() => store.read(key));
      if (read === null) return lastSeen.get(key);
      const held = read.answer === null ? null : opened(key, read.answer);
      if (held === null) {
        lastSeen.delete(key);
        return undefined;
      }
      lastSeen.set(key, held);
      return held;
    },
    async set(key, held) {
      lastSeen.set(key, held);
      const ttlMs = Math.max(0, held.expiresAt - clock.now().getTime()) + KEPT_AFTER_EXPIRY_MS;
      await asked(() => store.write(key, secrets.seal(JSON.stringify(held)), ttlMs));
    },
    async delete(key) {
      lastSeen.delete(key);
      await asked(() => store.remove(key));
    },
    async inTurn(key, run) {
      const turnKey = `${key}:buying`;
      await turn(turnKey);
      try {
        return await run();
      } finally {
        await asked(() => store.remove(turnKey));
      }
    },
  };
}
