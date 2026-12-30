import type { WireRequest, WireResponse, WireRoute, WireRouteAnswer } from "@12-apps/wiring";
import type { z } from "zod";

import type { AccountConsentRow, ConsentSource, RevokeSource } from "./consent";
import type { accountConsentBody, signupTickBody, unsubscribePageBody } from "./contract";
import { SIGNUP_MARKETING_COOKIE, SIGNUP_MARKETING_TTL_MS, signSignupTick } from "./signup-tick";
import type { TokenSigner } from "./token";
import { readUnsubscribeToken } from "./unsubscribe-token";

/** Who calls the sign-up and unsubscribe routes: anyone, no session. */
export interface ConsentVisitor {
  userAgent: string | null;
}

/** The signed-in buyer of the account's list and switch. */
export interface ConsentBuyer extends ConsentVisitor {
  userId: string;
  /** False for an impersonated session or an agent's bearer: consent is the person's own act. */
  personal: boolean;
}

/** A store as the routes need it. */
export interface ConsentStore {
  id: string;
  slug: string;
  /** The host's own answer when the store's owner closed it, else null. */
  gone: (() => Response) | null;
}

interface RouteAct<TSource> {
  userId: string;
  clientId: string;
  userAgent: string | null;
  source: TSource;
}

/** Everything the routes ask of the host. Nothing here has a default. */
export interface ConsentApiConfig {
  records: {
    list(userId: string): Promise<AccountConsentRow[]>;
    grant(act: RouteAct<ConsentSource>): Promise<unknown>;
    revoke(act: RouteAct<RevokeSource>): Promise<unknown>;
  };
  stores: {
    bySlug(slug: string): Promise<ConsentStore | null>;
    nameOf(clientId: string): Promise<string | null>;
    /** Does this store ask for marketing consent? */
    gateOn(clientId: string): Promise<boolean>;
  };
  signers: { signupTick: TokenSigner; unsubscribe: TokenSigner };
  /** Is the tick's cookie marked `Secure`? Asked at every answer. */
  secureCookie: () => boolean;
  /** The refusals, in the request's language. */
  copy: () => { impersonated: string; consentNotAsked: string; badToken: string };
}

const refusal = (status: number, error: string, code: string): WireResponse => ({ status, body: { error, code } });
const ok = (data: unknown): WireResponse => ({ status: 200, body: { data } });

/**
 * The account switch. A grant needs the store's gate on (409 otherwise: the
 * store never asked); a revoke never does, so a buyer can always stop the mail.
 */
async function switchConsent(config: ConsentApiConfig, { actor, body }: WireRequest<ConsentBuyer>): Promise<WireRouteAnswer> {
  if (!actor.personal) return refusal(403, config.copy().impersonated, "CONSENT_IMPERSONATED");
  const { tenantSlug, granted } = body as z.infer<typeof accountConsentBody>;
  const store = await config.stores.bySlug(tenantSlug);
  if (!store) return refusal(404, config.copy().consentNotAsked, "TENANT_NOT_FOUND");
  // A store its owner closed records no consent: the purge erased them, nothing writes one back.
  if (store.gone) return { response: store.gone() };
  if (granted && !(await config.stores.gateOn(store.id))) return refusal(409, config.copy().consentNotAsked, "CONSENT_NOT_ASKED");
  const act = { userId: actor.userId, clientId: store.id, userAgent: actor.userAgent, source: "ACCOUNT" as const };
  await (granted ? config.records.grant(act) : config.records.revoke(act));
  return ok({ tenantSlug: store.slug, granted });
}

/** Ticked at an open store that asks: the signed cookie. Anything else clears it. 204 either way. */
async function plantSignupTick(config: ConsentApiConfig, { body }: WireRequest<ConsentVisitor>): Promise<WireRouteAnswer> {
  const { tenantSlug, ticked } = body as z.infer<typeof signupTickBody>;
  const store = ticked && tenantSlug ? await config.stores.bySlug(tenantSlug) : null;
  const plant = store !== null && !store.gone && (await config.stores.gateOn(store.id));
  const value = plant ? signSignupTick(config.signers.signupTick, store.id, Date.now()) : "";
  const cookie = `${SIGNUP_MARKETING_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${plant ? SIGNUP_MARKETING_TTL_MS / 1000 : 0}`;
  return { response: new Response(null, { status: 204, headers: { "Set-Cookie": config.secureCookie() ? `${cookie}; Secure` : cookie } }) };
}

/** Is the link genuine, and whose store is it? Never writes: scanners open every URL in a mail. */
async function describeUnsubscribe(config: ConsentApiConfig, { query }: WireRequest<ConsentVisitor>): Promise<WireResponse> {
  const subject = readUnsubscribeToken(config.signers.unsubscribe, query.token ?? "");
  if (!subject) return ok({ valid: false, storeName: null });
  return ok({ valid: true, storeName: await config.stores.nameOf(subject.clientId) });
}

/** What the host hands `POST /marketing-unsubscribe`: the page's body, or the one-click's token. */
export type UnsubscribeInput = z.infer<typeof unsubscribePageBody> & { oneClick: boolean };

/** Revoke what a genuine token names. The gate is never asked: revoking is always possible. */
async function unsubscribe(config: ConsentApiConfig, { actor, body }: WireRequest<ConsentVisitor>): Promise<WireResponse> {
  const { token, clientId, oneClick } = body as UnsubscribeInput;
  const subject = readUnsubscribeToken(config.signers.unsubscribe, token);
  // A body that names a store must name the token's: a token for store A never revokes store B.
  if (!subject || (clientId !== undefined && clientId !== subject.clientId)) {
    return refusal(400, config.copy().badToken, "UNSUBSCRIBE_BAD_TOKEN");
  }
  const source = oneClick ? "LIST_UNSUBSCRIBE" : "UNSUBSCRIBE_LINK";
  await config.records.revoke({ userId: subject.userId, clientId: subject.clientId, source, userAgent: actor.userAgent });
  return ok({ unsubscribed: true });
}

/**
 * The buyer's consent routes. They answer; the host's route files guard: the
 * session, the strict input schemas (`./contract.ts`) and the envelope.
 */
export function createApiConsent(config: ConsentApiConfig): { routes: readonly WireRoute<ConsentBuyer, WireRouteAnswer>[] } {
  return {
    routes: [
      { method: "GET", path: "/marketing-consents", handle: async ({ actor }) => ok(await config.records.list(actor.userId)) },
      { method: "PUT", path: "/marketing-consents", handle: (request) => switchConsent(config, request) },
      { method: "PUT", path: "/marketing-consents/signup", kind: "public", handle: (request) => plantSignupTick(config, request) },
      { method: "GET", path: "/marketing-unsubscribe", kind: "public", handle: (request) => describeUnsubscribe(config, request) },
      { method: "POST", path: "/marketing-unsubscribe", kind: "public", handle: (request) => unsubscribe(config, request) },
    ],
  };
}

/** The RFC 8058 one-click: a form POST, the token in the header URL's query. Undefined for anything else, null with no token. */
export async function oneClickToken(request: Request): Promise<string | null | undefined> {
  const type = request.headers.get("content-type") ?? "";
  const text = await request.clone().text().catch(() => "");
  if (!type.includes("application/x-www-form-urlencoded") && !/^List-Unsubscribe=One-Click$/u.test(text.trim())) return undefined;
  return new URL(request.url).searchParams.get("token");
}
