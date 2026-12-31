import { describe, expect, it } from "vitest";

import { cachedToken, forgetToken, type TokenPurchase } from "../core/adapter-token";
import { sharedTokenCache } from "../core/token-store";
import { sharedTokenStore } from "./shared-token-store";

/**
 * FUT-9608: one store holds the access tokens of every process. Each
 * `process()` below is an engine's cache of its own over the same store, as a
 * web server and a jobs worker have.
 */

const T0 = Date.parse("2026-12-31T12:00:00.000Z");
const KEY = "IFOOD:PRODUCTION:app";
const DAY_MS = 24 * 60 * 60_000;

function host() {
  const shared = sharedTokenStore();
  const clock = { at: T0 };
  const logged: string[] = [];
  const waits: number[] = [];
  const secrets = {
    seal: (plaintext: string) => `sealed:${Buffer.from(plaintext).toString("base64")}`,
    open: (sealed: string) => {
      if (!sealed.startsWith("sealed:")) throw new Error("another key");
      return Buffer.from(sealed.slice("sealed:".length), "base64").toString();
    },
  };
  const process = (onWait?: () => void) =>
    sharedTokenCache({
      tokenStore: shared.store,
      secrets,
      clock: {
        now: () => new Date(clock.at),
        sleep: async (ms) => {
          waits.push(ms);
          onWait?.();
        },
      },
      logger: {
        info: (message) => logged.push(`info ${message}`),
        warn: (message) => logged.push(`warn ${message}`),
        error: (message) => logged.push(`error ${message}`),
      },
    });
  const bought: string[] = [];
  const buy = (life = 60_000) => async (): Promise<TokenPurchase> => {
    bought.push(`token-${bought.length + 1}`);
    return { token: bought.at(-1)!, expiresAt: clock.at + life };
  };
  const now = () => new Date(clock.at);
  return { ...shared, clock, logged, waits, process, bought, buy, now };
}

describe("one token for every process", () => {
  it("a token one process bought is the other's next token, sealed in the store", async () => {
    const h = host();
    const [web, worker] = [h.process(), h.process()];

    expect(await cachedToken({ tokens: web, now: h.now() }, KEY, h.buy())).toEqual({ token: "token-1" });
    expect(await cachedToken({ tokens: worker, now: h.now() }, KEY, h.buy())).toEqual({ token: "token-1" });

    expect(h.bought).toEqual(["token-1"]);
    expect([...h.texts.keys()]).toEqual([KEY]);
    expect(h.texts.get(KEY)).toMatch(/^sealed:/u);
    expect(h.texts.get(KEY)).not.toContain("token-1");
  });

  it("two processes that ask at once buy one: the second waits its turn and takes the first's", async () => {
    const h = host();
    const asks = [h.process(), h.process()].map((tokens) => cachedToken({ tokens, now: h.now() }, KEY, h.buy()));

    expect(await Promise.all(asks)).toEqual([{ token: "token-1" }, { token: "token-1" }]);
    expect(h.bought).toHaveLength(1);
    expect(h.waits.length).toBeGreaterThan(0);
    expect(h.claims.size).toBe(0);
  });

  it("a turn a dead process never gave back is waited for 5 s, then the token is bought and the turn freed", async () => {
    const h = host();
    await h.store.claim(`${KEY}:buying`, 30_000);

    expect(await cachedToken({ tokens: h.process(), now: h.now() }, KEY, h.buy())).toEqual({ token: "token-1" });

    expect(h.waits.reduce((sum, ms) => sum + ms, 0)).toBe(5_000);
    expect(h.claims.size).toBe(0);
  });

  it("a purchase that fails gives the turn back and stores nothing", async () => {
    const h = host();
    const refusal = { kind: "refused", status: 401, message: "bad app" } as const;

    expect(await cachedToken({ tokens: h.process(), now: h.now() }, KEY, async () => refusal)).toEqual(refusal);

    expect(h.claims.size).toBe(0);
    expect(h.texts.size).toBe(0);
  });

  it("a token stays as long as it lasts and one day more, so an expired one is still known to have been there", async () => {
    const h = host();
    const tokens = h.process();
    await cachedToken({ tokens, now: h.now() }, KEY, h.buy(60_000));
    expect(h.lifetimes.get(KEY)).toBe(60_000 + DAY_MS);

    await tokens.set(KEY, { token: "token-1", expiresAt: 0 });
    expect(h.lifetimes.get(KEY)).toBe(DAY_MS);
    expect(await h.process().get(KEY)).toEqual({ token: "token-1", expiresAt: 0 });
  });

  it("forgets a token for every process, but never the newer one another process put in its place", async () => {
    const h = host();
    const [web, worker] = [h.process(), h.process()];
    await cachedToken({ tokens: web, now: h.now() }, KEY, h.buy());

    await forgetToken(worker, KEY, "an older token");
    expect(await web.get(KEY)).toMatchObject({ token: "token-1" });
    await forgetToken(worker, KEY, "token-1");
    expect(await web.get(KEY)).toBeUndefined();
  });

  it("forgets a token once: one another process puts there in the same instant stays", async () => {
    const h = host();
    const [web, worker] = [h.process(), h.process()];
    await cachedToken({ tokens: web, now: h.now() }, KEY, h.buy());
    await web.delete(KEY);
    await worker.set(KEY, { token: "newer", expiresAt: T0 + 60_000 });

    expect(await web.get(KEY)).toMatchObject({ token: "newer" });
  });

  it("asks for a token bought since an instant, whichever process bought it", async () => {
    const h = host();
    const [web, worker] = [h.process(), h.process()];
    await cachedToken({ tokens: web, now: h.now() }, KEY, h.buy());

    h.clock.at = T0 + 10_000;
    expect(await cachedToken({ tokens: worker, now: h.now() }, KEY, h.buy(), { boughtSince: T0 })).toEqual({ token: "token-1" });
    expect(await cachedToken({ tokens: worker, now: h.now() }, KEY, h.buy(), { boughtSince: T0 + 1 })).toEqual({ token: "token-2" });
    // One of unknown age is never taken for a recent one.
    await web.set(KEY, { token: "old", expiresAt: T0 + 60_000 });
    expect(await cachedToken({ tokens: worker, now: h.now() }, KEY, h.buy(), { boughtSince: 0 })).toEqual({ token: "token-3" });
  });
});

describe("a token that is still valid", () => {
  it("is read with no turn taken to buy", async () => {
    const h = host();
    const web = h.process();
    await cachedToken({ tokens: web, now: h.now() }, KEY, h.buy());
    h.claims.add(`${KEY}:buying`);

    expect(await cachedToken({ tokens: web, now: h.now() }, KEY, h.buy())).toEqual({ token: "token-1" });
    expect(h.waits).toEqual([]);
  });
});

describe("a store that does not answer", () => {
  it("each process goes on with the token it last saw, and says so once when it starts and once when it ends", async () => {
    const h = host();
    const web = h.process();
    await cachedToken({ tokens: web, now: h.now() }, KEY, h.buy());

    h.state.down = true;
    expect(await cachedToken({ tokens: web, now: h.now() }, KEY, h.buy())).toEqual({ token: "token-1" });
    expect(await cachedToken({ tokens: web, now: h.now() }, KEY, h.buy())).toEqual({ token: "token-1" });
    expect(h.bought).toHaveLength(1);
    expect(h.logged).toEqual([
      "error marketplace.tokens: the shared store does not answer, each process keeps its own tokens: connection refused",
    ]);

    h.state.down = false;
    await web.get(KEY);
    expect(h.logged.at(-1)).toBe("info marketplace.tokens: the shared store answers again");
    await web.get(KEY);
    expect(h.logged).toHaveLength(2);

    h.state.down = true;
    await web.get(KEY);
    expect(h.logged).toHaveLength(3);
  });

  it("a token read from the store, bought by another process, is the one gone on with", async () => {
    const h = host();
    const [web, worker] = [h.process(), h.process()];
    await cachedToken({ tokens: web, now: h.now() }, KEY, h.buy());
    await worker.get(KEY);

    h.state.down = true;
    expect(await worker.get(KEY)).toMatchObject({ token: "token-1" });
  });

  it("a process that saw none buys one without waiting, and keeps it", async () => {
    const h = host();
    h.state.down = true;
    const web = h.process();

    expect(await cachedToken({ tokens: web, now: h.now() }, KEY, h.buy())).toEqual({ token: "token-1" });
    expect(await cachedToken({ tokens: web, now: h.now() }, KEY, h.buy())).toEqual({ token: "token-1" });
    expect(h.waits).toEqual([]);
    await web.delete(KEY);
    expect(await web.get(KEY)).toBeUndefined();
  });

  it("says so when a removal is the first thing it does not answer", async () => {
    const h = host();
    h.state.down = true;
    await h.process().delete(KEY);
    expect(h.logged).toHaveLength(1);
  });

  it("a token another process forgot is not brought back by a later outage", async () => {
    const h = host();
    const [web, worker] = [h.process(), h.process()];
    await cachedToken({ tokens: web, now: h.now() }, KEY, h.buy());
    await worker.delete(KEY);
    expect(await web.get(KEY)).toBeUndefined();

    h.state.down = true;
    expect(await web.get(KEY)).toBeUndefined();
  });
});

describe("a store that reads and takes nothing new", () => {
  it("one purchase serves every call, one line says so, and the token goes in once the store takes it", async () => {
    const h = host();
    const web = h.process();
    h.state.full = true;

    for (let call = 0; call < 3; call += 1) expect(await cachedToken({ tokens: web, now: h.now() }, KEY, h.buy())).toEqual({ token: "token-1" });
    expect(h.bought).toHaveLength(1);
    expect(h.logged).toEqual(["error marketplace.tokens: the shared store does not answer, each process keeps its own tokens: out of memory"]);

    h.state.full = false;
    await web.get(KEY);
    expect(await h.process().get(KEY)).toMatchObject({ token: "token-1" });
    expect(h.logged.slice(1)).toEqual(["info marketplace.tokens: the shared store answers again"]);
  });
});

describe("a store that comes back in two steps", () => {
  it("is said to answer again only once it takes new tokens too", async () => {
    const h = host();
    const web = h.process();
    h.state.down = true;
    await web.get(KEY);
    await web.set(KEY, { token: "token-1", expiresAt: T0 + 60_000 });

    h.state.down = false;
    h.state.full = true;
    await web.get(KEY);
    expect(h.logged).toHaveLength(1);

    h.state.full = false;
    await web.get(KEY);
    expect(h.logged.slice(1)).toEqual(["info marketplace.tokens: the shared store answers again"]);
  });

  it("a slow write that lands does not settle the newer one that was refused meanwhile", async () => {
    const h = host();
    const web = h.process();
    const { write } = h.store;
    const landing: (() => void)[] = [];
    h.store.write = async (...args) => {
      await new Promise<void>((resolve) => landing.push(resolve));
      return write(...args);
    };
    const slow = web.set(KEY, { token: "older", expiresAt: T0 + 60_000 });
    h.store.write = async () => Promise.reject(new Error("out of memory"));
    h.clock.at += 1_000;
    await web.set(KEY, { token: "newer", expiresAt: T0 + 90_000 });
    h.store.write = write;
    landing[0]!();
    await slow;

    expect(await web.get(KEY)).toMatchObject({ token: "newer" });
    expect(await h.process().get(KEY)).toMatchObject({ token: "newer" });
  });
});

const START = "error marketplace.tokens: the shared store does not answer, each process keeps its own tokens: out of memory";
const END = "info marketplace.tokens: the shared store answers again";
type Host = ReturnType<typeof host>;

/** Each leaves the process with a refused write or turn behind it, and nothing owed. */
const outages: [string, (on: Host, asking: ReturnType<Host["process"]>) => Promise<void>][] = [
  [
    "another process changed the key later",
    async (on, asking) => {
      const other = on.process();
      on.state.full = true;
      await asking.set(KEY, { token: "web's", expiresAt: T0 + 60_000 });
      on.state.full = false;
      on.clock.at += 1_000;
      await other.set(KEY, { token: "worker's", expiresAt: T0 + 60_000 });
    },
  ],
  [
    "the turn was refused and so was the purchase",
    async (on, asking) => {
      on.state.full = true;
      await cachedToken({ tokens: asking, now: on.now() }, KEY, async () => ({ kind: "refused", status: 401, message: "bad app" }));
      on.state.full = false;
    },
  ],
  [
    "only giving the turn back failed",
    async (on, asking) => {
      const { remove } = on.store;
      on.store.remove = async () => Promise.reject(new Error("out of memory"));
      await cachedToken({ tokens: asking, now: on.now() }, KEY, on.buy());
      on.store.remove = remove;
    },
  ],
];

describe("an outage that leaves nothing to write again", () => {
  it.each(outages)("%s: its end is said at the next read, and so is a second outage", async (_name, outage) => {
    const on = host();
    const asking = on.process();
    await outage(on, asking);
    expect(on.logged).toEqual([START]);

    const held = await asking.get(KEY);
    expect(on.logged).toEqual([START, END]);
    expect(await asking.get(KEY)).toEqual(held);

    on.state.full = true;
    await asking.set(KEY, { token: "later", expiresAt: T0 + 60_000 });
    expect(on.logged).toEqual([START, END, START]);
  });

  const OTHER = "RAPPI:PRODUCTION:app";

  /** `web` with a token the store refuses under `KEY` alone, whatever else it takes. */
  async function oneKeyRefused() {
    const on = host();
    const asking = on.process();
    const { write } = on.store;
    on.store.write = async (key, text, ttlMs) => (key === KEY ? Promise.reject(new Error("out of memory")) : write(key, text, ttlMs));
    await asking.set(KEY, { token: "token-1", expiresAt: T0 + 60_000 });
    return { h: on, web: asking, mend: () => void (on.store.write = write) };
  }

  it("goes on while one key's token is refused, whatever else the store takes: one line", async () => {
    const { h, web } = await oneKeyRefused();
    for (let round = 0; round < 3; round += 1) {
      await web.get(OTHER);
      await web.set(OTHER, { token: "other", expiresAt: T0 + 60_000 });
      await web.inTurn!(OTHER, async () => undefined);
      expect(await web.get(KEY)).toMatchObject({ token: "token-1" });
    }
    expect(h.logged).toEqual([START]);
  });

  it("is over at another key's read, which puts the refused token in", async () => {
    const { h, web, mend } = await oneKeyRefused();
    mend();
    expect(await web.get(OTHER)).toBeUndefined();
    expect(h.logged).toEqual([START, END]);
    expect(await h.process().get(KEY)).toMatchObject({ token: "token-1" });
  });

  it("is not over because a full store removes the refused token", async () => {
    const { h, web } = await oneKeyRefused();
    await web.delete(KEY);
    expect(h.logged).toEqual([START]);
  });

  it("is not over while the store still takes nothing, and a healthy store is asked for no turn", async () => {
    const h = host();
    const web = h.process();
    await web.get(KEY);
    expect(h.claims.size).toBe(0);

    h.state.full = true;
    await web.set(KEY, { token: "token-1", expiresAt: T0 + 60_000 });
    await web.get(OTHER);
    expect(h.logged).toEqual([START]);
  });
});

describe("a change made while the store was out", () => {
  /** Two processes that saw `token-1`; then the store goes out and a second passes. */
  async function outage() {
    const h = host();
    const [web, worker] = [h.process(), h.process()];
    await cachedToken({ tokens: web, now: h.now() }, KEY, h.buy());
    await worker.get(KEY);
    h.state.down = true;
    h.clock.at += 1_000;
    return { h, web, worker };
  }

  it("a newer token replaces the older one the store still holds, for every process", async () => {
    const { h, web, worker } = await outage();
    await web.set(KEY, { token: "newer", expiresAt: T0 + 90_000 });

    h.state.down = false;
    expect(await web.get(KEY)).toMatchObject({ token: "newer" });
    expect(await worker.get(KEY)).toMatchObject({ token: "newer" });
  });

  it("a forgotten token stays forgotten, for every process", async () => {
    const { h, web, worker } = await outage();
    await web.delete(KEY);

    h.state.down = false;
    expect(await web.get(KEY)).toBeUndefined();
    expect(await worker.get(KEY)).toBeUndefined();
  });

  it("gives way to a token another process put there later, and is not made again after it", async () => {
    const { h, web, worker } = await outage();
    await web.set(KEY, { token: "web's", expiresAt: T0 + 90_000 });
    h.state.down = false;
    h.clock.at += 1_000;
    await worker.set(KEY, { token: "worker's", expiresAt: T0 + 80_000 });

    expect(await web.get(KEY)).toMatchObject({ token: "worker's" });
    await worker.delete(KEY);
    expect(await web.get(KEY)).toBeUndefined();
  });
});

describe("a stored text that is no token", () => {
  it.each([
    ["sealed under another key", "other:abc", 1],
    ["not a token once opened", `sealed:${Buffer.from("null").toString("base64")}`, 0],
    ["with no expiry", `sealed:${Buffer.from('{"token":"t"}').toString("base64")}`, 0],
  ])("%s is bought again and written over", async (_name, text, warnings) => {
    const h = host();
    h.texts.set(KEY, text);

    expect(await cachedToken({ tokens: h.process(), now: h.now() }, KEY, h.buy())).toEqual({ token: "token-1" });
    expect(await h.process().get(KEY)).toEqual({ token: "token-1", expiresAt: T0 + 60_000, boughtAt: T0 });
    // Read twice: before the turn and in it.
    expect(h.logged.filter((line) => line.startsWith("warn"))).toHaveLength(warnings * 2);
    expect(h.logged.join("\n")).not.toContain("abc");
  });
});
