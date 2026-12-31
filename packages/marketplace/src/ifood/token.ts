import {
  tokenGrantResultOf,
  type AdapterCallContext,
  type MarketplaceHttpResponse,
  type OutboundResult,
} from "../core/adapter";
import { cachedToken, forgetToken, type TokenPurchase } from "../core/adapter-token";
import type { CachedToken } from "../core/token-cache-port";

/**
 * iFood's access token, and which one a call speaks with. The token of a
 * centralized app carries the stores that authorized the app WHEN IT WAS
 * BOUGHT (FUT-9608): one bought before a store authorized neither lists that
 * store nor may act for it until it expires, about six hours later.
 */

/** iFood's merchant API. Sandbox and production share the host; the credentials differ. */
export const IFOOD_API = "https://merchant-api.ifood.com.br";
/** Where a token is bought. */
export const IFOOD_TOKEN_URL = `${IFOOD_API}/authentication/v1.0/oauth/token`;

/**
 * The token cache key: per environment and merchant app, or, for a store
 * linked through the software's app (FUT-5613), the store's own grant key, so
 * deleting it after a 401 forgets that store's token and nobody else's.
 */
export const ifoodTokenKey = (ctx: AdapterCallContext): string =>
  ctx.grant ? ctx.grant.key : `IFOOD:${ctx.environment}:${ctx.credentials.clientId}`;

/** iFood's OAuth answer, read defensively: a missing field is "no token". */
function tokenOf(body: string): { token: string; expiresInSeconds: number } | null {
  try {
    const parsed = JSON.parse(body) as { accessToken?: unknown; expiresIn?: unknown };
    if (typeof parsed.accessToken !== "string" || parsed.accessToken === "") return null;
    const expires = typeof parsed.expiresIn === "number" && parsed.expiresIn > 0 ? parsed.expiresIn : 3600;
    return { token: parsed.accessToken, expiresInSeconds: expires };
  } catch {
    return null;
  }
}

/** One client-credentials grant of this merchant app. */
async function buyToken(ctx: AdapterCallContext): Promise<TokenPurchase> {
  const response = await ctx.http({
    method: "POST",
    url: IFOOD_TOKEN_URL,
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grantType: "client_credentials",
      clientId: ctx.credentials.clientId,
      clientSecret: ctx.credentials.clientSecret,
    }).toString(),
  });
  if (response.status < 200 || response.status >= 300) return tokenGrantResultOf(response);
  const token = tokenOf(response.body);
  if (!token) return { kind: "retry", reason: "iFood answered the token grant without a token" };
  return { token: token.token, expiresAt: ctx.now.getTime() + token.expiresInSeconds * 1000 };
}

/** Which cached token a call may speak with. */
export interface IfoodTokenAge {
  /** Only one bought at or after this instant (epoch ms); absent, any that has not expired. */
  boughtSince?: number;
}

/**
 * A bearer token for this merchant app, from the engine's token cache or a
 * fresh client-credentials grant (or, linked, the store's grant). Keyed by the
 * app's client id, so two stores with two apps never share one, and bought once
 * however many calls ask.
 *
 * Renewed only once expired, never early: "Renove tokens de autenticação
 * apenas quando expirados, não antecipadamente" (iFood's Order homologation
 * criteria, FUT-5984). Three answers renew it sooner: a 401, one 403 per store
 * ({@link sendAsStore}), and a store in the middle of linking (`age`).
 */
export async function bearer(ctx: AdapterCallContext, age: IfoodTokenAge = {}): Promise<{ token: string } | OutboundResult> {
  // A linked store: its refresh token buys the token, never a client-credentials grant.
  if (ctx.grant) return ctx.grant.accessToken();
  return cachedToken(ctx, ifoodTokenKey(ctx), () => buyToken(ctx), age);
}

/** Where a store's refusal is remembered: beside the app's token, for every process. */
const refusedKey = (ctx: AdapterCallContext, merchantId: string): string => `${ifoodTokenKey(ctx)}:refused:${merchantId}`;

/** Whether iFood refused this store lately, on a token that carried every authorization of its time. */
async function rememberedRefused(ctx: AdapterCallContext, merchantId: string): Promise<boolean> {
  const refused = await ctx.tokens.get(refusedKey(ctx, merchantId));
  return refused !== undefined && refused.expiresAt > ctx.now.getTime();
}

/** The cached token when it is `token` and this very call bought it, else null. */
async function boughtByThisCall(ctx: AdapterCallContext, token: string): Promise<CachedToken | null> {
  const held = await ctx.tokens.get(ifoodTokenKey(ctx));
  return held?.token === token && held.boughtAt !== undefined && held.boughtAt >= ctx.now.getTime() ? held : null;
}

/**
 * iFood answered 403 to a call for this store: may the store have authorized
 * the app after `token` was bought? True once per store, and the token is then
 * forgotten so the call is made again with a newer one. False, and the refusal
 * stands:
 *
 * - the token was bought by this very call, so it carries every authorization
 *   there is: remembered until that token expires, so the store's next calls
 *   cost no purchase, and two refused stores never renew it in turns;
 * - the store is remembered as refused;
 * - the call names no store, or speaks with the store's own grant.
 */
async function mayPredateStore(ctx: AdapterCallContext, token: string): Promise<boolean> {
  const merchantId = ctx.merchantId?.trim() ?? "";
  if (ctx.grant || merchantId === "" || (await rememberedRefused(ctx, merchantId))) return false;
  const own = await boughtByThisCall(ctx, token);
  if (own) {
    await ctx.tokens.set(refusedKey(ctx, merchantId), { token: "refused", expiresAt: own.expiresAt });
    return false;
  }
  await forgetToken(ctx.tokens, ifoodTokenKey(ctx), token);
  return true;
}

/** The refused token, one another process bought meanwhile, and one of our own: a 403 is never asked a fourth time. */
const STORE_ROUNDS = 3;

/**
 * One authenticated call for the store `ctx.merchantId` names: iFood's answer,
 * or why there is no token. A 403 is asked again with a newer token once per
 * store ({@link mayPredateStore}); a refused call changed nothing at iFood, so
 * repeating it is safe. A 401 forgets the token and is the caller's to judge.
 */
export async function sendAsStore(
  ctx: AdapterCallContext,
  send: (token: string) => Promise<MarketplaceHttpResponse>,
  age: IfoodTokenAge = {},
): Promise<MarketplaceHttpResponse | OutboundResult> {
  for (let round = 1; ; round += 1) {
    const auth = await bearer(ctx, age);
    if (!("token" in auth)) return auth;
    const response = await send(auth.token);
    if (response.status === 401) await forgetToken(ctx.tokens, ifoodTokenKey(ctx), auth.token);
    if (response.status !== 403 || round === STORE_ROUNDS || !(await mayPredateStore(ctx, auth.token))) return response;
  }
}

/**
 * One authenticated call, its token renewed once on a 401: the token is
 * forgotten, a new one bought and the call made again, inside the same call
 * (iFood: "Prepare seu aplicativo para solicitar um novo token quando receber
 * status 401"). A second 401 forgets that one too and answers `null`.
 */
export async function withIfoodToken(
  ctx: AdapterCallContext,
  call: (token: string) => Promise<MarketplaceHttpResponse>,
  age: IfoodTokenAge = {},
): Promise<MarketplaceHttpResponse | OutboundResult | null> {
  for (let round = 0; round < 2; round += 1) {
    const response = await sendAsStore(ctx, call, age);
    if ("kind" in response || response.status !== 401) return response;
  }
  return null;
}
