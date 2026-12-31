import type { AdapterCallContext, OutboundResult } from "../core/adapter";
import { cachedToken, callMerchantId, merchantTokenKey, type TokenPurchase } from "../core/adapter-token";
import { pacedCall, paceWaitMs } from "../core/call-pace";
import { ninetyNineFoodCall, type NinetyNineFoodAnswer, type NinetyNineFoodRequest } from "./client";
import { NINETY_NINE_FOOD_PROVIDER } from "./normalize";

/**
 * The store's `auth_token` on the 99Food Open Platform (FUT-7704): bought with
 * the app's credentials and the store's `app_shop_id`, and lasting minutes.
 *
 * `get` reads the store's current token, and `refresh` makes a new one that a
 * later `get` reads. 99Food allows each once per 30 s and makes no second
 * token within 2 minutes of a refresh. Nothing here waits for a limit
 * (`../core/call-pace.ts`):
 *
 * - a token this process knows has expired: `refresh`, then `get`, at once;
 * - a process that knows no token: `get`. Answered 10102 (expired) it asks for
 *   the refresh and ends in a retry, since its second `get` would come inside
 *   the 30 s; the next attempt's `get` reads the new token.
 */

/** The store never authorized the app, or took it back: only a new link cures it. */
const STORE_NOT_AUTHORIZED = 10101;
/** The store's token expired: refresh it, then get it. */
const TOKEN_EXPIRED = 10102;
/** 14105: no such app. 14106: its secret is wrong. Our app's own credentials, never the store's. */
const APP_REFUSED: ReadonlySet<number> = new Set([14105, 14106]);

const GET_EVERY_MS = 30_000;
/** The longer of refresh's two limits: 1 per 30 s, and no new token within 2 minutes. */
const REFRESH_EVERY_MS = 2 * 60_000;

type Stop = Exclude<OutboundResult, { kind: "accepted" }>;

/**
 * An answer that is not `ok`, as the engine acts on it. Final: the store's
 * authorization is missing (the connection is flagged) and the app's
 * credentials are wrong (it is not: the store did nothing). Any other errno,
 * a refused rate limit included, is a retry that names it.
 *
 * Status 0, never a 4xx: a final 4xx on a fetch makes the engine flag the
 * connection by itself, which a wrong app secret must not do.
 */
async function stopOf(ctx: AdapterCallContext, answer: Exclude<NinetyNineFoodAnswer, { kind: "ok" }>): Promise<Stop> {
  if (answer.kind === "retry") return answer;
  const said = `99Food errno ${answer.errno}: ${answer.message}`;
  if (answer.errno === STORE_NOT_AUTHORIZED) await ctx.connectionRefused?.();
  else if (!APP_REFUSED.has(answer.errno)) return { kind: "retry", reason: said };
  return { kind: "refused", status: 0, message: said, own: true };
}

const credentialsCall = (ctx: AdapterCallContext, merchantId: string, action: "get" | "refresh"): Promise<NinetyNineFoodAnswer> =>
  ninetyNineFoodCall(ctx, {
    // The docs name GET; POST is taken too and keeps the secret out of the URL.
    method: "POST",
    path: `/v1/auth/authtoken/${action}`,
    // The id goes as its digits: the form 99Food is known to take here.
    fields: { app_id: ctx.credentials.clientId, app_secret: ctx.credentials.clientSecret, app_shop_id: merchantId },
  });

/**
 * Ask for a new token, for a `get` to read. `null` when it was asked for, now
 * or under 2 minutes ago (the new token may already be there); else the stop.
 * One that failed says how long until a refresh is allowed again: no `get`
 * reads a new token before it.
 */
async function refresh(ctx: AdapterCallContext, key: string, merchantId: string): Promise<Stop | null> {
  const paced = await pacedCall(ctx, `${key}:refresh`, REFRESH_EVERY_MS, () => credentialsCall(ctx, merchantId, "refresh"));
  if (paced.kind === "retry" || paced.answer.kind === "ok") return null;
  const stop = await stopOf(ctx, paced.answer);
  return stop.kind === "retry" ? { ...stop, retryAfterMs: paceWaitMs(ctx, `${key}:refresh`) } : stop;
}

/** `get`'s data as the token, or a retry when it holds none. */
function purchaseOf(data: unknown): TokenPurchase {
  const { auth_token: token, token_expiration_time: expires } = (data ?? {}) as Record<string, unknown>;
  if (typeof token !== "string" || token === "" || typeof expires !== "number") {
    return { kind: "retry", reason: "99Food answered without a store token" };
  }
  return { token, expiresAt: expires * 1000 };
}

async function buyToken(ctx: AdapterCallContext, key: string, merchantId: string): Promise<TokenPurchase> {
  // `cachedToken` buys only when it has no valid token: one still in the cache is one that expired.
  if (await ctx.tokens.get(key)) {
    const stop = await refresh(ctx, key, merchantId);
    if (stop) return stop;
  }
  const paced = await pacedCall(ctx, `${key}:get`, GET_EVERY_MS, () => credentialsCall(ctx, merchantId, "get"));
  if (paced.kind === "retry") return { ...paced, reason: `99Food store token ${paced.reason}` };
  const { answer } = paced;
  if (answer.kind === "ok") return purchaseOf(answer.data);
  if (answer.kind !== "errno" || answer.errno !== TOKEN_EXPIRED) return stopOf(ctx, answer);
  const refreshInMs = paceWaitMs(ctx, `${key}:refresh`);
  const stop = await refresh(ctx, key, merchantId);
  if (stop) return stop;
  const getInMs = paceWaitMs(ctx, `${key}:get`);
  // The refresh asked for may have failed, now or before: say that it was asked, never that it is under way.
  const reason = `99Food store token expired, and a refresh was asked for in the last 2 minutes: the next get is allowed in ${Math.ceil(getInMs / 1000)} s`;
  // Refreshed just now: the next `get` reads the new token. Refreshed before, and still 10102: only a new refresh helps.
  return { kind: "retry", reason, retryAfterMs: refreshInMs > 0 ? refreshInMs : getInMs };
}

/** The store's token: the cached one while it lasts, else one bought for every call that asks at once. */
export async function ninetyNineFoodStoreToken(ctx: AdapterCallContext): Promise<{ token: string } | OutboundResult> {
  const merchant = callMerchantId(ctx);
  if (!("merchantId" in merchant)) return merchant;
  const { merchantId } = merchant;
  const key = merchantTokenKey(NINETY_NINE_FOOD_PROVIDER, ctx, merchantId);
  return cachedToken(ctx, key, () => buyToken(ctx, key, merchantId));
}

/** What a store's call answers: the data, an errno that is the caller's to judge, or a refusal or retry about our access. */
export type NinetyNineFoodStoreAnswer = Exclude<NinetyNineFoodAnswer, { kind: "retry" }> | OutboundResult;

/**
 * One call as the store: `auth_token` is added to the fields (the query of a
 * GET, the body of a POST). A token 99Food calls expired before its time is
 * renewed, and the call made once more.
 */
export async function ninetyNineFoodStoreCall(ctx: AdapterCallContext, request: NinetyNineFoodRequest): Promise<NinetyNineFoodStoreAnswer> {
  for (let attempt = 1; ; attempt += 1) {
    const bought = await ninetyNineFoodStoreToken(ctx);
    if (!("token" in bought)) return bought;
    const answer = await ninetyNineFoodCall(ctx, { ...request, fields: { ...request.fields, auth_token: bought.token } });
    if (answer.kind !== "errno") return answer;
    if (answer.errno === STORE_NOT_AUTHORIZED || APP_REFUSED.has(answer.errno)) return stopOf(ctx, answer);
    if (answer.errno !== TOKEN_EXPIRED) return answer;
    await expire(ctx, bought.token);
    if (attempt === 2) return stopOf(ctx, answer);
  }
}

/** Mark `token` expired, unless another call already replaced it. It stays in the cache, so the next buy refreshes first. */
async function expire(ctx: AdapterCallContext, token: string): Promise<void> {
  const key = merchantTokenKey(NINETY_NINE_FOOD_PROVIDER, ctx, ctx.merchantId?.trim() ?? "");
  if ((await ctx.tokens.get(key))?.token === token) await ctx.tokens.set(key, { token, expiresAt: 0 });
}
