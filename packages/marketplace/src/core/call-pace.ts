import type { AdapterCallContext, OutboundResult } from "./adapter";
import type { AdapterTokenCache } from "./token-cache-port";

/**
 * Calls a marketplace allows only once per interval (FUT-7704). Provider-neutral:
 * the adapter says which call (`key`) and how often.
 *
 * Never waits: the port is called from web requests and from jobs alike, and a
 * wait would hold either. A call asked again too soon is answered with a retry
 * at once that names the time left, and the marketplace is not called.
 *
 * Kept in memory, per engine and so per PROCESS: two processes can each make
 * the same call inside one interval. The marketplace then refuses one of them,
 * and the adapter must read that refusal as transient.
 */
const openings = new WeakMap<AdapterTokenCache, Map<string, number>>();

type PaceContext = Pick<AdapterCallContext, "tokens" | "now">;

/** How long until the call under `key` is allowed again, in ms; 0 when it is allowed now. */
export function paceWaitMs(ctx: PaceContext, key: string): number {
  const opensAt = openings.get(ctx.tokens)?.get(key) ?? 0;
  return Math.max(0, opensAt - ctx.now.getTime());
}

/** What a paced call answers: the call's own answer, or the retry given instead of calling. */
export type PacedAnswer<T> = { kind: "called"; answer: T } | Extract<OutboundResult, { kind: "retry" }>;

/** Run `call` unless the same `key` was called less than `everyMs` ago. A call that throws counts as made. */
export async function pacedCall<T>(ctx: PaceContext, key: string, everyMs: number, call: () => Promise<T>): Promise<PacedAnswer<T>> {
  const wait = paceWaitMs(ctx, key);
  if (wait > 0) return { kind: "retry", reason: `asked again too soon: the next call is allowed in ${Math.ceil(wait / 1000)} s`, retryAfterMs: wait };
  const opens = openings.get(ctx.tokens) ?? new Map<string, number>();
  openings.set(ctx.tokens, opens);
  opens.set(key, ctx.now.getTime() + everyMs);
  return { kind: "called", answer: await call() };
}
