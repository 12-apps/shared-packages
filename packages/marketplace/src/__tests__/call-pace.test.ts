import { describe, expect, it } from "vitest";

import type { AdapterTokenCache } from "../core/token-cache-port";
import { pacedCall, paceWaitMs } from "../core/call-pace";

/** FUT-7704: one call per interval, a second ask answered at once and never sent. */

const T0 = Date.parse("2026-12-21T12:00:00.000Z");
const at = (tokens: AdapterTokenCache, ms: number) => ({ tokens, now: new Date(T0 + ms) });

/** A call that counts how often it was made. */
function counted() {
  const made = { times: 0 };
  return { made, call: async () => `answer ${(made.times += 1)}` };
}

describe("pacedCall", () => {
  it("[C1] makes the first call; one inside the interval is a retry that says how long is left, and is not made", async () => {
    const tokens: AdapterTokenCache = new Map();
    const { made, call } = counted();

    expect(await pacedCall(at(tokens, 0), "get", 30_000, call)).toEqual({ kind: "called", answer: "answer 1" });
    expect(await pacedCall(at(tokens, 10_500), "get", 30_000, call)).toEqual({
      kind: "retry",
      reason: "asked again too soon: the next call is allowed in 20 s",
      retryAfterMs: 19_500,
    });
    expect(made.times).toBe(1);
  });

  it("[C2] makes the call again once the interval ended, and counts the next one from there", async () => {
    const tokens: AdapterTokenCache = new Map();
    const { call } = counted();
    await pacedCall(at(tokens, 0), "get", 30_000, call);

    expect(paceWaitMs(at(tokens, 29_999), "get")).toBe(1);
    expect(paceWaitMs(at(tokens, 30_000), "get")).toBe(0);
    expect(await pacedCall(at(tokens, 30_000), "get", 30_000, call)).toEqual({ kind: "called", answer: "answer 2" });
    expect(paceWaitMs(at(tokens, 30_000), "get")).toBe(30_000);
  });

  it("[C3] paces each key and each engine apart", async () => {
    const tokens: AdapterTokenCache = new Map();
    const { made, call } = counted();
    await pacedCall(at(tokens, 0), "store-1", 30_000, call);
    await pacedCall(at(tokens, 0), "store-2", 30_000, call);
    await pacedCall(at(new Map(), 0), "store-1", 30_000, call);
    expect(made.times).toBe(3);
  });

  it("[C4] counts a call that threw: it may have reached the marketplace", async () => {
    const tokens: AdapterTokenCache = new Map();
    await expect(pacedCall(at(tokens, 0), "get", 30_000, () => Promise.reject(new Error("socket hang up")))).rejects.toThrow("socket hang up");
    expect(paceWaitMs(at(tokens, 0), "get")).toBe(30_000);
  });
});
