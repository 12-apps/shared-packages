import { describe, expect, it } from "vitest";

import { NOW, type Harness } from "../../__tests__/harness";
import { throughQueue } from "../../__tests__/waiting-queue";
import { EXPIRED, REFRESHED, answer, tokenAnswer } from "./open-platform";
import { FIRST, MINUTE, accepted, confirmed, food, refusing, runCancel, runConfirm, runStep, steps, wait, type Kind } from "./order-calls";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case builds its OWN harness and its own 99Food inside the case, and
   the module's lists are read only: the rule reads a call on either as a
   write to shared state. */

/**
 * The five order calls when 99Food's limits leave the store with no token
 * (FUT-7876's wait, on FUT-7708's calls): the retry says how long, and the
 * engine keeps that inside what the order allows. `[guard]` marks a retry
 * whose time nobody knows: it names none.
 */

const SECOND = 1_000;
const SECOND_RUN = { attempt: 2, maxAttempts: 3 };
/** The outbound job's own first backoff. */
const BACKOFF_MS = 30 * SECOND;
const FAR = Date.parse("2030-01-01T00:00:00.000Z");
const TOKEN = tokenAnswer("token-new", FAR);
const RATE_LIMITS = [
  ["errno 10005", answer(10005, "Rate limit")],
  ["HTTP 429", { status: 429, body: "slow down" }],
] as const;

type Food = ReturnType<typeof food>;
type Call = "confirm" | "cancel" | "ready" | "delivered" | "finish";
interface Owed {
  h: Harness;
  run: (attempt?: typeof FIRST) => Promise<{ kind: string }>;
}

/** The order's last step owed, 99Food having taken its `ready`. */
async function afterReady(http: Food, kind: Kind): Promise<Owed> {
  const { h, orderId } = await confirmed(http, kind);
  await runStep(h, orderId, "READY");
  if (!steps(h).includes("READY SENT")) throw new Error(`ready was not sent: ${steps(h).join(", ")}`);
  // Past the life of a short token, so the next call needs a new one.
  wait(h, 5 * MINUTE);
  return { h, run: (attempt) => runStep(h, orderId, "HANDED_OVER", attempt, "k2") };
}

const OWED: Record<Call, (http: Food) => Promise<Owed>> = {
  confirm: async (http) => {
    const { h, orderId } = await accepted(http);
    return { h, run: (attempt) => runConfirm(h, orderId, attempt) };
  },
  cancel: async (http) => {
    const { h, orderId } = await refusing(http);
    return { h, run: (attempt) => runCancel(h, orderId, attempt) };
  },
  ready: async (http) => {
    const { h, orderId } = await confirmed(http);
    return { h, run: (attempt) => runStep(h, orderId, "READY", attempt) };
  },
  delivered: (http) => afterReady(http, "store"),
  finish: (http) => afterReady(http, "pickup"),
};

/** What the job threw to be run again. A run that ended is a failed case. */
async function retried(run: Promise<{ kind: string }>): Promise<{ name: string; retryAfterMs?: number }> {
  const thrown: unknown = await run.then(
    (outcome) => new Error(`ended ${outcome.kind}`),
    (error: unknown) => error,
  );
  const { name, retryAfterMs } = thrown as Error & { retryAfterMs?: number };
  return { name, retryAfterMs };
}
const waits = (retryAfterMs: number | undefined) => ({ name: "OutboundRetryError", retryAfterMs });

const ROWS = [
  ["E1", "confirm"],
  ["E2", "cancel"],
  ["E3", "ready"],
  ["E3", "delivered"],
  ["E3", "finish"],
] as const;
const CASES = ROWS.flatMap(([row, call]) => RATE_LIMITS.map(([name, limited]) => [row, call, name, limited] as const));

describe("a rate limit, on each of the five calls", () => {
  it.each(CASES)("[%s] %s: the token's refresh answered %s, so the retry carries the 2 minutes until the next one", async (_row, call, _name, limited) => {
    // `delivered` and `finish` follow a `ready` that had a token; the others start with none.
    const needsReady = call === "delivered" || call === "finish";
    const short = tokenAnswer("token-short", NOW.getTime() + 2 * MINUTE);
    const http = food({ get: needsReady ? [short, EXPIRED] : [EXPIRED], refresh: [limited] });
    const { run } = await OWED[call](http);

    expect(await retried(run(FIRST))).toEqual(waits(2 * MINUTE));
    expect(http.bodies(call)).toEqual([]);
  });

  it.each(CASES)("[%s] [guard] %s itself answered %s: 99Food says no time, so the retry names none", async (_row, call, _name, limited) => {
    const http = food({ [call]: [limited] });
    const { run } = await OWED[call](http);

    expect(await retried(run(FIRST))).toEqual(waits(undefined));
    expect(http.bodies(call)).toHaveLength(1);
  });
});

describe("a token 99Food calls expired", () => {
  it("[C12] renewed inside the 30 seconds of the last `get`: the retry carries what is left of them, and the next run confirms", async () => {
    const http = food({ confirm: [new Error("timeout"), EXPIRED, answer(0, "ok", "true")] });
    const { h, run } = await OWED.confirm(http);
    await retried(run(FIRST));
    wait(h, 10 * SECOND);

    expect(await retried(run(SECOND_RUN))).toEqual(waits(20 * SECOND));
    expect(http.everything()).toEqual(["get", "confirm", "confirm", "refresh"]);

    wait(h, 20 * SECOND);
    expect(await run({ attempt: 3, maxAttempts: 3 })).toMatchObject({ kind: "done" });
    expect(http.everything().slice(4)).toEqual(["get", "confirm"]);
  });
});

/** Run an owed call as its queue would, on the harness's clock. */
function queued({ h, run }: Owed) {
  const start = h.clock.at.getTime();
  return throughQueue({ backoffMs: BACKOFF_MS, run, at: (ms) => h.setNow(new Date(start + ms)) });
}

describe("the wait and the 5 minutes", () => {
  /** No token at first, and a refresh that fails `times` times. */
  const failing = (times: number) =>
    food({ get: [EXPIRED, EXPIRED, TOKEN], refresh: [...Array.from({ length: times }, () => answer(10005, "Rate limit")), REFRESHED] });

  it("[X19] a cancel's wait that ends inside the 5-minute window is carried", async () => {
    const { h, run } = await OWED.cancel(failing(1));
    wait(h, 3 * MINUTE - 1);
    expect(await retried(run(SECOND_RUN))).toEqual(waits(2 * MINUTE));
  });

  it("[X19] one that would end on the window is not: the job keeps its own backoff, and tries again inside it", async () => {
    const { h, run } = await OWED.cancel(failing(1));
    wait(h, 3 * MINUTE);
    expect(await retried(run(SECOND_RUN))).toEqual(waits(undefined));
  });

  it("[X19] a cancel that waits for its token is sent and confirmed inside the window", async () => {
    const http = failing(1);
    const owed = await OWED.cancel(http);

    const { outcome, endedAt } = await queued(owed);

    expect(outcome.kind).toBe("done");
    expect(endedAt).toBe(3 * MINUTE);
    expect(http.calls()).toEqual(["cancel"]);
    expect(owed.h.cancellationFailed).toEqual([]);
  });

  it("[C10] an order accepted at once: every refresh failing, the confirm's last run still starts inside the 5 minutes", async () => {
    const owed = await OWED.confirm(food({ get: [EXPIRED], refresh: [answer(10005, "Rate limit")] }));

    const { outcome, endedAt } = await queued(owed);

    expect(outcome.kind).toBe("failed");
    expect(endedAt).toBe(4 * MINUTE);
  });
});
