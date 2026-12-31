import { outboundResultOf, type MarketplaceHttpResponse, type OutboundResult } from "../core/adapter";
import type { CategoryCallContext } from "../core/category-sync-port";
import { IFOOD_API, sendAsStore } from "./token";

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
  const response = await sendAsStore({ ...ctx, merchantId: ctx.externalMerchantId }, (token) =>
    ctx.http({
      method,
      url: catalogUrl(ctx.externalMerchantId, path),
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
  );
  if ("kind" in response) return response.kind === "accepted" ? { kind: "retry", reason: "unexpected token answer" } : response;
  if (response.status !== 401) return response;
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
