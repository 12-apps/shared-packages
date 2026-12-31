import type { AdapterCallContext, MarketplaceHttpResponse } from "../core/adapter";
import { outboundResultOf } from "../core/adapter";
import type { AppLinkCallContext, LinkResult, LinkedMerchant, MarketplaceAppLinking } from "../core/linking-port";
import { asString, pick } from "../core/payload-read";
import { IFOOD_API, withIfoodToken, type IfoodTokenAge } from "./token";

/**
 * iFood's CENTRALIZED-APP linking, the wire format only (FUT-5798).
 *
 * The store authorizes the software's app on iFood's Portal do Parceiro; the
 * app's own `client_credentials` token then lists that store with the others
 * that authorized it, and the store picks its own. iFood offers its webhook
 * only to centralized apps, which is why the software links this way.
 *
 * - `GET /merchant/v1.0/merchants?page=&size=` (size default 100) → 200
 *   `[{ id, name, corporateName }]`: every store the app may act for.
 * - `GET /merchant/v1.0/merchants/{merchantId}` → 200 with `address`
 *   (sandbox, 2026-12-02: `id, name, corporateName, description,
 *   averageTicket, type, createdAt, test, status, address, operations`).
 *   Neither carries a CNPJ.
 *
 * The token is the one every outbound call of the app uses, from the same
 * cache key. It carries the stores that authorized the app when it was bought
 * (`./token`), so the LIST asks for one no older than {@link LINK_TOKEN_MS}
 * and leaves it there: every process's next call speaks for the new store too
 * (FUT-9608).
 *
 * ESTIMATED, not settled by iFood's pages: the address fields' names
 * (`street`/`streetName`, `number`/`streetNumber`, `district`/`neighborhood`),
 * read with fallbacks; and the portal's apps page as the place to authorize.
 */

const MERCHANTS_URL = `${IFOOD_API}/merchant/v1.0/merchants`;
/** One page of the merchant list; iFood's documented default. */
const MERCHANT_PAGE_SIZE = 100;
/** How old a token the list may be asked with: checks that come together buy one. */
export const LINK_TOKEN_MS = 10_000;
/** A ceiling on pages read, so a misbehaving answer cannot loop. */
const MAX_MERCHANT_PAGES = 20;
/** Where a store authorizes the software's app: the Portal do Parceiro's apps page. */
export const IFOOD_APPS_PORTAL_URL = "https://portal.ifood.com.br/apps";

function json(body: string): unknown {
  try {
    return body === "" ? null : (JSON.parse(body) as unknown);
  } catch {
    return null;
  }
}

const adapterContext = (ctx: AppLinkCallContext): AdapterCallContext => ({
  http: ctx.http,
  credentials: ctx.credentials,
  environment: ctx.environment,
  tokens: ctx.tokens,
  now: ctx.now,
});

/** One GET with the app's token; its 2xx body read by `read`. */
async function get<T>(ctx: AppLinkCallContext, url: string, read: (body: unknown) => T | null, age: IfoodTokenAge = {}): Promise<LinkResult<T>> {
  try {
    const response = await withIfoodToken(
      adapterContext(ctx),
      (token) => ctx.http({ method: "GET", url, headers: { Authorization: `Bearer ${token}` } }),
      age,
    );
    if (response === null) return { kind: "refused", status: 401, message: "iFood refused the app's token" };
    if ("kind" in response) return response.kind === "accepted" ? { kind: "retry", reason: "no answer" } : response;
    const result = outboundResultOf(response as MarketplaceHttpResponse);
    if (result.kind !== "accepted") return result;
    const value = read(json(response.body));
    return value === null ? { kind: "refused", status: response.status, message: "iFood's answer is not the documented shape" } : { kind: "ok", value };
  } catch (error) {
    return { kind: "retry", reason: error instanceof Error ? error.message : String(error) };
  }
}

function merchantsOf(body: unknown): LinkedMerchant[] | null {
  if (!Array.isArray(body)) return null;
  return body.flatMap((raw: unknown) => {
    const id = asString(pick(raw, "id"));
    return id ? [{ id, name: asString(pick(raw, "name")), corporateName: asString(pick(raw, "corporateName")) }] : [];
  });
}

const first = (raw: unknown, ...keys: string[]): string | null => {
  for (const key of keys) {
    const value = pick(raw, key);
    const text = typeof value === "number" ? String(value) : asString(value);
    if (text && text.trim() !== "") return text.trim();
  }
  return null;
};

/** "Rua Pernambuco, 1000 · Savassi": the street and number, then the district; null when the detail carries no street. */
export function ifoodAddressLine(body: unknown): string | null {
  const address = pick(body, "address");
  const street = first(address, "street", "streetName");
  if (!street) return null;
  const number = first(address, "number", "streetNumber");
  const district = first(address, "district", "neighborhood");
  // The sandbox's street already carries the number and the district ("Ramal Bujari, 122, Bujari"): never twice.
  const line = number && !street.includes(number) ? `${street}, ${number}` : street;
  return district && !line.includes(district) ? `${line} · ${district}` : line;
}

/** Every store the app may act for, page by page until a short page. */
async function listMerchants(ctx: AppLinkCallContext): Promise<LinkResult<LinkedMerchant[]>> {
  const all: LinkedMerchant[] = [];
  const age = { boughtSince: ctx.now.getTime() - LINK_TOKEN_MS };
  for (let page = 1; page <= MAX_MERCHANT_PAGES; page += 1) {
    const answer = await get(ctx, `${MERCHANTS_URL}?page=${page}&size=${MERCHANT_PAGE_SIZE}`, merchantsOf, age);
    if (answer.kind !== "ok") return answer;
    all.push(...answer.value);
    if (answer.value.length < MERCHANT_PAGE_SIZE) break;
  }
  return { kind: "ok", value: all };
}

/** The iFood adapter's centralized linking half. */
export const IFOOD_APP_LINKING: MarketplaceAppLinking = {
  portalUrl: IFOOD_APPS_PORTAL_URL,
  merchants: listMerchants,
  address: (ctx, merchantId) => get(ctx, `${MERCHANTS_URL}/${encodeURIComponent(merchantId)}`, (body) => (body === null ? null : { line: ifoodAddressLine(body) })).then(
    (answer) => (answer.kind === "ok" ? { kind: "ok", value: answer.value.line } : answer),
  ),
};
