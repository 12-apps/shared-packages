import type { AdapterCallContext } from "../core/adapter";
import type { LinkResult } from "../core/linking-port";
import type { MarketplaceMerchantApi, MerchantDetails, MerchantStatus } from "../core/merchant-port";
import { asString, pick } from "../core/payload-read";
import { ifoodAddressLine } from "./app-linking";
import { call, ifoodInterrupt, ifoodInterruptions, ifoodRemoveInterruption, notOk, settled } from "./interruptions";
import { IFOOD_API } from "./outbound";

/**
 * iFood's merchant capability (FUT-7393), the wire format only: the store's
 * details, its status, and the interruptions a person sets by hand
 * (`./interruptions.ts`), all on the Merchant API v1, through the store's
 * connection.
 *
 * - `GET /merchant/v1.0/merchants/{merchantId}` → 200 with `id`, `name`, `address`.
 * - `GET /merchant/v1.0/merchants/{merchantId}/status` → 200 with one entry
 *   per operation (test merchant, 2026-12-18: `[{ salesChannel, operation:
 *   "delivery", available, state, validations: [{ id, state, message: { title } }],
 *   message: { title: "Loja aberta" } }]`).
 *
 * A 403 is iFood's answer to an app without the Merchant module; it comes
 * back as `refused` with status 403, and the host words it.
 */

const merchantUrl = (merchantId: string): string => `${IFOOD_API}/merchant/v1.0/merchants/${encodeURIComponent(merchantId)}`;

const SHAPE = "iFood's answer is not the documented shape";

/** One GET, its 2xx body read by `read`; an unreadable body is refused with {@link SHAPE}. */
async function get<T>(ctx: AdapterCallContext, url: string, read: (body: unknown) => T | null): Promise<LinkResult<T>> {
  try {
    const response = await call(ctx, { method: "GET", url });
    if (settled(response)) return response;
    const failure = notOk(response);
    if (failure) return failure;
    let body: unknown = null;
    try {
      body = JSON.parse(response.body) as unknown;
    } catch {
      body = null;
    }
    const value = read(body);
    return value === null ? { kind: "refused", status: response.status, message: SHAPE } : { kind: "ok", value };
  } catch (error) {
    return { kind: "retry", reason: error instanceof Error ? error.message : String(error) };
  }
}

function detailsOf(body: unknown): MerchantDetails | null {
  const id = asString(pick(body, "id"));
  return id ? { id, name: asString(pick(body, "name")), address: ifoodAddressLine(body) } : null;
}

const title = (entry: unknown): string | null => asString(pick(entry, "message", "title"));

/** The delivery operation's entry, else the first one. */
function operationOf(body: unknown[]): unknown {
  return body.find((entry) => asString(pick(entry, "operation"))?.toLowerCase() === "delivery") ?? body[0];
}

/** The status off iFood's answer: the delivery operation, and the first check that is not OK. */
function statusOf(body: unknown): MerchantStatus | null {
  if (!Array.isArray(body) || body.length === 0) return null;
  const entry = operationOf(body);
  const validations = pick(entry, "validations");
  const failing = Array.isArray(validations) ? validations.find((check) => asString(pick(check, "state")) !== "OK") : undefined;
  return {
    available: pick(entry, "available") === true,
    state: asString(pick(entry, "state")) ?? "UNKNOWN",
    title: title(entry),
    reason: failing === undefined ? null : title(failing),
  };
}

/** The iFood adapter's merchant capability. */
export const IFOOD_MERCHANT: MarketplaceMerchantApi = {
  details: (ctx, merchantId) => get(ctx, merchantUrl(merchantId), detailsOf),
  status: (ctx, merchantId) => get(ctx, `${merchantUrl(merchantId)}/status`, statusOf),
  interruptions: ifoodInterruptions,
  interrupt: ifoodInterrupt,
  removeInterruption: ifoodRemoveInterruption,
};
