import type { AdapterCallContext, AdapterTokenCache, OutboundResult } from "./adapter";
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

/**
 * The token under `key`: the cached one while it is valid, else one `buy`
 * (shared by every concurrent ask), cached until its `expiresAt`. A refusal
 * or a retry is answered as is and caches nothing.
 */
export function cachedToken(
  ctx: Pick<AdapterCallContext, "tokens" | "now">,
  key: string,
  buy: () => Promise<TokenPurchase>,
): Promise<{ token: string } | OutboundResult> {
  const cached = ctx.tokens.get(key);
  if (cached && cached.expiresAt > ctx.now.getTime()) return Promise.resolve({ token: cached.token });
  return singleFlightToken(ctx.tokens, key, async () => {
    const bought = await buy();
    if (!("token" in bought)) return bought;
    ctx.tokens.set(key, { token: bought.token, expiresAt: bought.expiresAt });
    return { token: bought.token };
  });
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
