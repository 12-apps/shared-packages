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

/** What a process did last to a key, and when (epoch ms): the token it put there, or none when it forgot it. */
interface Change {
  at: number;
  held?: CachedToken;
}

/** A stored text as the change that wrote it, or null when it is not one. */
function changeIn(text: string): Required<Change> | null {
  const parsed = JSON.parse(text) as (Partial<CachedToken> & { at?: unknown }) | null;
  if (typeof parsed?.token !== "string" || typeof parsed.expiresAt !== "number") return null;
  const held = { token: parsed.token, expiresAt: parsed.expiresAt, ...(typeof parsed.boughtAt === "number" ? { boughtAt: parsed.boughtAt } : {}) };
  return { held, at: typeof parsed.at === "number" ? parsed.at : 0 };
}

const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** What a store can stop doing by itself: a full one still reads and removes, and takes nothing new. */
type Ability = "read" | "write";

/**
 * The host's store behind one place that hears it fail, and says once when that
 * starts and once when it ends. While a change is owed, writes are still lost,
 * whatever else the store takes.
 */
function storeLine({ tokenStore: store, logger }: TokenPorts, owes: () => boolean) {
  const lost = new Set<Ability>();

  function failed(ability: Ability, error: unknown): void {
    if (lost.size === 0) logger.error(`marketplace.tokens: the shared store does not answer, each process keeps its own tokens: ${reasonOf(error)}`);
    lost.add(ability);
  }

  function works(ability: Ability): void {
    if (ability === "write" && owes()) return;
    if (lost.delete(ability) && lost.size === 0) logger.info("marketplace.tokens: the shared store answers again");
  }

  /** Ask the store; `null` in place of an answer it did not give. */
  async function tried<T>(ability: Ability, ask: () => Promise<T>): Promise<{ answer: T } | null> {
    try {
      return { answer: await ask() };
    } catch (error) {
      failed(ability, error);
      return null;
    }
  }

  /** The same, and an answer ends the outage of that ability. */
  async function asked<T>(ability: Ability, ask: () => Promise<T>): Promise<{ answer: T } | null> {
    const answered = await tried(ability, ask);
    if (answered) works(ability);
    return answered;
  }

  /** Remove `key`: whether it was. A store that removes may still take nothing new, so this ends no outage. */
  const removed = async (key: string): Promise<boolean> => (await tried("write", () => store.remove(key))) !== null;

  return { asked, tried, removed, works, writesLost: () => lost.has("write") };
}

/** The token text in the store: how one is written, and what one says. */
function sealedTokens({ secrets, logger }: TokenPorts) {
  return {
    sealed: (held: CachedToken, at: number): string => secrets.seal(JSON.stringify({ ...held, at })),
    opened(key: string, text: string): Required<Change> | null {
      try {
        return changeIn(secrets.open(text));
      } catch (error) {
        // Sealed under another key, or damaged: bought again, and written over.
        logger.warn(`marketplace.tokens: the token under ${key} does not open: ${reasonOf(error)}`);
        return null;
      }
    },
  };
}

/**
 * The engine's token cache over the host's shared store. While the store does
 * not answer, or answers and takes nothing new, each process goes on with the
 * tokens it last saw, and one line says so when that starts and one when it
 * ends. A change the store did not take is made again at the key's next read,
 * unless another process changed the key later.
 */
export function sharedTokenCache(ports: TokenPorts): AdapterTokenCache {
  const { tokenStore: store, clock } = ports;
  const { sealed, opened } = sealedTokens(ports);
  /** What this process last saw: read only while the store does not answer. */
  const lastSeen = new Map<string, CachedToken>();
  /** The changes the store did not take. */
  const owed = new Map<string, Change>();
  const { asked, tried, removed, works, writesLost } = storeLine(ports, () => owed.size > 0);

  async function written(key: string, at: number, held: CachedToken): Promise<boolean> {
    const ttlMs = Math.max(0, held.expiresAt - clock.now().getTime()) + KEPT_AFTER_EXPIRY_MS;
    return (await tried("write", () => store.write(key, sealed(held, at), ttlMs))) !== null;
  }

  /** Make `change` in the store. One it does not take stays owed. */
  async function make(key: string, change: Change): Promise<void> {
    owed.set(key, change);
    const made = change.held ? await written(key, change.at, change.held) : await removed(key);
    if (made && owed.get(key) === change) owed.delete(key);
    if (made && change.held) works("write");
  }

  const wait = (ms: number): Promise<void> => clock.sleep?.(ms) ?? new Promise<void>((resolve) => setTimeout(resolve, ms));

  /** Wait for this process's turn on `key`. Ends without it when the store is out or the wait is over. */
  async function turn(key: string): Promise<void> {
    for (let waited = 0; waited < TURN_WAIT_MS; waited += TURN_STEP_MS) {
      const claimed = await asked("write", () => store.claim(key, TURN_MS));
      if (claimed === null || claimed.answer) return;
      await wait(TURN_STEP_MS);
    }
  }

  /**
   * `key` has nothing to write, so its read cannot hear writes come back. Hear it
   * from a change another key owes or, with none, from a turn nobody takes.
   */
  async function hearWrites(key: string): Promise<void> {
    const [other] = owed.keys();
    if (other !== undefined) await get(other);
    else await asked("write", () => store.claim(`${key}:back`, 1_000));
  }

  async function get(key: string): Promise<CachedToken | undefined> {
    const read = await asked("read", () => store.read(key));
    if (read === null) return lastSeen.get(key);
    const stored = read.answer === null ? null : opened(key, read.answer);
    const mine = owed.get(key);
    if (mine && (stored === null || stored.at <= mine.at)) {
      await make(key, mine);
      return mine.held;
    }
    owed.delete(key);
    if (stored === null) lastSeen.delete(key);
    else lastSeen.set(key, stored.held);
    if (writesLost()) await hearWrites(key);
    return stored?.held;
  }

  return {
    get,
    async set(key, held) {
      lastSeen.set(key, held);
      await make(key, { at: clock.now().getTime(), held });
    },
    async delete(key) {
      lastSeen.delete(key);
      await make(key, { at: clock.now().getTime() });
    },
    async inTurn(key, run) {
      const turnKey = `${key}:buying`;
      await turn(turnKey);
      try {
        return await run();
      } finally {
        await removed(turnKey);
      }
    },
  };
}
