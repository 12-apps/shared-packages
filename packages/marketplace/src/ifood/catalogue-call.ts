import { outboundResultOf, type MarketplaceHttpResponse, type OutboundResult } from "../core/adapter";
import type { CategoryCallContext } from "../core/category-sync-port";
import { IFOOD_API, bearer, ifoodTokenKey } from "./outbound";

/** One authenticated call to iFood's Catalog API v2.0, and how its answer reads (FUT-4768; split out of `./catalogue.ts`). */

const catalogUrl = (merchantId: string, path: string): string =>
  `${IFOOD_API}/catalog/v2.0/merchants/${encodeURIComponent(merchantId)}/${path}`;


export type Failure = Exclude<OutboundResult, { kind: "accepted" }>;

/** One authenticated call to the catalogue: the raw answer, or the failure that ends it. */
export async function call(
  ctx: CategoryCallContext,
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
): Promise<MarketplaceHttpResponse | Failure> {
  const auth = await bearer(ctx);
  if (!("token" in auth)) return auth.kind === "accepted" ? { kind: "retry", reason: "unexpected token answer" } : auth;
  const response = await ctx.http({
    method,
    url: catalogUrl(ctx.externalMerchantId, path),
    headers: {
      Authorization: `Bearer ${auth.token}`,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (response.status !== 401) return response;
  ctx.tokens.delete(ifoodTokenKey(ctx));
  return { kind: "retry", reason: "iFood refused the token" };
}

/** A non-2xx answer as the failure it is (never `accepted`). */
export function failureOf(response: MarketplaceHttpResponse): Failure {
  const result = outboundResultOf(response);
  return result.kind === "accepted" ? { kind: "retry", reason: "unexpected answer" } : result;
}

export const ok = (response: MarketplaceHttpResponse): boolean => response.status >= 200 && response.status < 300;

export function parse(body: string): unknown {
  try {
    return JSON.parse(body) as unknown;
  } catch {
    return null;
  }
}
