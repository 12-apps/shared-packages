import type { AdapterCallContext, OutboundResult } from "./adapter";
import type { AdapterTokenCache } from "./token-cache-port";
import type { MarketplaceProvider } from "./types";

/**
 * Tokens an adapter buys, kept in the engine's one {@link AdapterTokenCache}
 * (FUT-7701). Provider-neutral: the adapter says how a token is bought and
 * under which key it sits; the engine's rules are these, for every marketplace:
 *
 * - a token past its expiry is never served (renewed only once expired, never
 *   early, as iFood's homologation asks, FUT-5984);
 * - however many calls ask for one key at once, ONE buy runs and they all get
 *   its answer (as a linked connection's grant does, FUT-5613);
 * - a refused or lost buy caches nothing, and a buy that throws is a retry.
 */

/** What a buy answers: the token and when it stops being valid (epoch ms), or why there is none. */
export type TokenPurchase = { token: string; expiresAt: number } | OutboundResult;

/** The buys running now, per token cache (that is, per engine) and key. */
const inflight = new WeakMap<AdapterTokenCache, Map<string, Promise<{ token: string } | OutboundResult>>>();

/**
 * Run `call` once per (cache, key) at a time: a second ask while it runs gets
 * the same answer. A thrown call answers a retry with its message.
 */
export function singleFlightToken(
  tokens: AdapterTokenCache,
  key: string,
  call: () => Promise<{ token: string } | OutboundResult>,
): Promise<{ token: string } | OutboundResult> {
  let running = inflight.get(tokens);
  if (!running) {
    running = new Map();
    inflight.set(tokens, running);
  }
  const pending = running.get(key);
  if (pending) return pending;
  const flight = running;
  // Started at once, as a direct call would be; a synchronous throw is caught like a rejection.
  const answer = (async () => call())()
    .catch((error: unknown): OutboundResult => ({
      kind: "retry",
      reason: error instanceof Error ? error.message : String(error),
    }))
    .finally(() => flight.delete(key));
  flight.set(key, answer);
  return answer;
}

/** Run the purchase of `key` alone, in this process and in every other the cache is shared with. */
export async function aloneBuying<T>(tokens: AdapterTokenCache, key: string, buy: () => Promise<T>): Promise<T> {
  return tokens.inTurn ? tokens.inTurn(key, buy) : buy();
}

/** Forget `token` under `key`, unless another call or process already replaced it. */
export async function forgetToken(tokens: AdapterTokenCache, key: string, token: string): Promise<void> {
  if ((await tokens.get(key))?.token === token) await tokens.delete(key);
}

/**
 * The token under `key`: the cached one while it is valid, else one `buy`
 * (shared by every concurrent ask, in every process), cached until its
 * `expiresAt`. A refusal or a retry is answered as is and caches nothing.
 * `boughtSince` asks for one bought at or after that instant: what a token can
 * do may be fixed when it is bought.
 */
export async function cachedToken(
  ctx: Pick<AdapterCallContext, "tokens" | "now">,
  key: string,
  buy: () => Promise<TokenPurchase>,
  options: { boughtSince?: number } = {},
): Promise<{ token: string } | OutboundResult> {
  const now = ctx.now.getTime();
  const usable = async (): Promise<{ token: string } | null> => {
    const held = await ctx.tokens.get(key);
    if (!held || held.expiresAt <= now) return null;
    if (options.boughtSince !== undefined && (held.boughtAt === undefined || held.boughtAt < options.boughtSince)) return null;
    return { token: held.token };
  };
  const cached = await usable();
  if (cached) return cached;
  return singleFlightToken(ctx.tokens, key, () =>
    aloneBuying(ctx.tokens, key, async () => {
      // Bought by whoever held the turn before.
      const meanwhile = await usable();
      if (meanwhile) return meanwhile;
      const bought = await buy();
      if (!("token" in bought)) return bought;
      await ctx.tokens.set(key, { token: bought.token, expiresAt: bought.expiresAt, boughtAt: now });
      return { token: bought.token };
    }),
  );
}

/**
 * The cache key of a token bought for ONE merchant through an app: per
 * marketplace, environment, app and merchant, so two stores of one app never
 * share a token.
 */
export const merchantTokenKey = (
  provider: MarketplaceProvider,
  ctx: Pick<AdapterCallContext, "environment" | "credentials">,
  merchantId: string,
): string => `${provider}:${ctx.environment}:${ctx.credentials.clientId}:merchant:${merchantId}`;

/**
 * The merchant this call is for (`AdapterCallContext.merchantId`), or the
 * final refusal of a call that names none: a marketplace that needs it is
 * never called with an empty id. `own`: it is our connection that is
 * incomplete, never the marketplace's judgement of an order; not retried.
 */
export function callMerchantId(ctx: Pick<AdapterCallContext, "merchantId">): { merchantId: string } | OutboundResult {
  const merchantId = ctx.merchantId?.trim() ?? "";
  if (merchantId === "") return { kind: "refused", status: 0, message: "the connection names no merchant", own: true };
  return { merchantId };
}
