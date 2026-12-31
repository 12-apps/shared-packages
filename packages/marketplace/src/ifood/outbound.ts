import {
  answered,
  outboundResultOf,
  type AdapterCallContext,
  type CancellationRequestInput,
  type MarketplaceAcknowledgement,
  type OrderCancellationReason,
  type OrderCancellationReasonsResult,
  type OutboundOrderRef,
  type OutboundResult,
  type StatusFacts,
  type StatusStep,
} from "../core/adapter";
import { IFOOD_API, withIfoodToken } from "./token";

/**
 * The iFood adapter's OUTBOUND half: auth, URLs and payload shapes. Everything
 * here is iFood's wire format and nothing else — the job that calls it, its
 * retries and what a failure shows are the engine's (`../core/outbound.ts`).
 *
 * UNVERIFIED. iFood's developer portal refused our reader, so every URL, body
 * field below (and the reason codes in `./copy.ts`) comes from the portal's search snippets
 * (2026-11-11), not from a page we could read whole. They are in THIS file and
 * nowhere else so that the homologation run against iFood's sandbox, once
 * homologation credentials exist, corrects one file. Tests never reach
 * iFood: the HTTP client is the host's port, answered by a fake.
 */

const orderUrl = (externalOrderId: string, action: string): string =>
  `${IFOOD_API}/order/v1.0/orders/${encodeURIComponent(externalOrderId)}/${action}`;

/**
 * iFood's order-manager portal. No per-order deep link was found in the
 * snippets, so the app link opens the portal, where the order is on the
 * first screen while it is live.
 */
export const IFOOD_PORTAL_URL = "https://portal.ifood.com.br/";

/** One authenticated request to an order's resource. */
function callOrder(
  ctx: AdapterCallContext,
  externalOrderId: string,
  action: string,
  body?: unknown,
  method: "POST" | "GET" = "POST",
): Promise<OutboundResult> {
  return answered(async () => {
    const response = await withIfoodToken(ctx, (token) =>
      ctx.http({
        method,
        url: orderUrl(externalOrderId, action),
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
    );
    if (response === null) return { kind: "retry", reason: "iFood refused the token" };
    return "kind" in response ? response : outboundResultOf(response);
  });
}

/** One authenticated POST to an order's resource. */
function postOrder(ctx: AdapterCallContext, externalOrderId: string, action: string, body?: unknown): Promise<OutboundResult> {
  return callOrder(ctx, externalOrderId, action, body);
}

/** Tell iFood the store accepted the order. No body: the URL names the order. */
export function ifoodConfirm(ctx: AdapterCallContext, order: OutboundOrderRef): Promise<OutboundResult> {
  return postOrder(ctx, order.externalOrderId, "confirm");
}

/** Ask iFood to cancel the order with one of its reason codes. */
export function ifoodRequestCancellation(
  ctx: AdapterCallContext,
  order: OutboundOrderRef,
  input: CancellationRequestInput,
): Promise<OutboundResult> {
  // `{ reason, cancellationCode }` (FUT-6440): iFood refuses the code alone with `400 InvalidParameter:
  // Field 'cancellationCode' is required`. The code is one of the order's own `cancellationReasons`
  // (FUT-5984), sent as the string iFood listed it (its type is not confirmed by a page we could read:
  // the homologation run decides); `reason` is the store's text, else the reason's label.
  const code = input.reason.code.trim();
  // No code, nothing asked: a request iFood can only refuse is a FAILED of ours, never a silent 400.
  if (code === "") return Promise.resolve({ kind: "refused", status: 0, message: "no iFood cancellation code to send", own: true });
  const reason = input.text.trim() || input.reason.label.trim() || code;
  return postOrder(ctx, order.externalOrderId, "requestCancellation", { reason, cancellationCode: code });
}

/** iFood's reasons for this order, read live (FUT-5984): `[{ cancelCodeId, description }]`, bare or under `reasons`. */
function reasonsOf(body: string): OrderCancellationReason[] | null {
  try {
    const parsed = JSON.parse(body) as unknown;
    const list = Array.isArray(parsed) ? parsed : (parsed as { reasons?: unknown } | null)?.reasons;
    if (!Array.isArray(list)) return null;
    return list.flatMap((entry: unknown) => {
      // iFood lists `{ cancelCodeId, description }` (FUT-6440); `code` is kept for the shape read before it.
      const { cancelCodeId, code: listed, description } = (entry ?? {}) as { cancelCodeId?: unknown; code?: unknown; description?: unknown };
      const code = cancelCodeId ?? listed;
      if (typeof code !== "string" && typeof code !== "number") return [];
      // A blank code could only be refused: never offered.
      if (String(code).trim() === "") return [];
      return [{ code: String(code), description: typeof description === "string" ? description : String(code) }];
    });
  } catch {
    return null;
  }
}

/** `GET /order/v1.0/orders/{id}/cancellationReasons`: the codes iFood accepts for cancelling this order now. */
export async function ifoodOrderCancellationReasons(
  ctx: AdapterCallContext,
  order: { externalOrderId: string },
): Promise<OrderCancellationReasonsResult> {
  let body = "";
  const result = await answered(async () => {
    const response = await withIfoodToken(ctx, (token) =>
      ctx.http({ method: "GET", url: orderUrl(order.externalOrderId, "cancellationReasons"), headers: { Authorization: `Bearer ${token}` } }),
    );
    if (response === null) return { kind: "retry", reason: "iFood refused the token" };
    if ("kind" in response) return response;
    body = response.body;
    return outboundResultOf(response);
  });
  if (result.kind !== "accepted") return result;
  const reasons = reasonsOf(body);
  return reasons ? { kind: "reasons", reasons } : { kind: "retry", reason: "iFood answered the reasons with no list" };
}

/** iFood keeps an event 8 hours (`polling-overview`: "até 8 horas"); an older one is never acknowledged. */
const IFOOD_EVENT_RETENTION_MS = 8 * 60 * 60_000;

/**
 * Acknowledge recorded events (FUT-5984): `POST /events/v1.0/events/acknowledgment`
 * with `[{ id }]`, at most 2000 ids a call ("Limite: até 2000 IDs por requisição").
 */
export const IFOOD_ACKNOWLEDGEMENT: MarketplaceAcknowledgement = {
  batchSize: 2000,
  retentionMs: IFOOD_EVENT_RETENTION_MS,
  send: (ctx, eventIds) =>
    answered(async () => {
      const body = JSON.stringify(eventIds.map((id) => ({ id })));
      const response = await withIfoodToken(ctx, (token) =>
        ctx.http({
          method: "POST",
          url: `${IFOOD_API}/events/v1.0/events/acknowledgment`,
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body,
        }),
      );
      if (response === null) return { kind: "retry", reason: "iFood refused the token" };
      return "kind" in response ? response : outboundResultOf(response);
    }),
};

/**
 * What iFood is told, per step (FUT-4653). ESTIMATED, every row: iFood's
 * developer portal answered 403 behind Cloudflare to our reader
 * (https://developer.ifood.com.br, 2026-11-25), so the endpoint names below are
 * the Merchant API's commonly documented ones (`order/v1.0`), not read off a
 * page.
 *
 * - READY: `POST /orders/{id}/readyToPickup`, for every order: CONFIRMED for
 *   the merchant's own bag by the Order Endpoints page (read 2026-12-02), which
 *   wants it before the dispatch. The homologation page spells it PUT; the
 *   Endpoints page's POST is kept.
 * - DISPATCHED: `POST /orders/{id}/dispatch`, only for `deliveredBy: MERCHANT`,
 *   strictly after READY ({@link ifoodStatusPrerequisite}).
 * - HANDED_OVER: none. iFood has no conclude endpoint for a merchant;
 *   CONCLUDED is iFood's own event.
 */
const STATUS_ACTION: Readonly<Record<string, (facts: StatusFacts) => string | null>> = {
  // Every order, the merchant's own bag included (FUT-5984, `endpoints.md`: "Para entrega própria,
  // notifique o pedido pronto via `POST /orders/{id}/readyToPickup` antes de despachar via `/dispatch`").
  READY: () => "readyToPickup",
  DISPATCHED: (facts) => (facts.deliveredBy === "MERCHANT" ? "dispatch" : null),
};

/** A merchant bag's dispatch goes strictly after its `readyToPickup` (FUT-5984). */
export function ifoodStatusPrerequisite(facts: StatusFacts): StatusStep | null {
  return facts.step === "DISPATCHED" && facts.deliveredBy === "MERCHANT" ? "READY" : null;
}

/** Whether iFood takes this step for this kind of order: answered offline. */
export function ifoodStatusSupported(facts: StatusFacts): boolean {
  return STATUS_ACTION[facts.step]?.(facts) != null;
}

/** Tell iFood a step happened. `unsupported` when it has no endpoint for it. */
export async function ifoodInformStatus(
  ctx: AdapterCallContext,
  order: OutboundOrderRef,
  facts: StatusFacts,
): Promise<OutboundResult | { kind: "unsupported" }> {
  const action = STATUS_ACTION[facts.step]?.(facts) ?? null;
  return action === null ? { kind: "unsupported" } : postOrder(ctx, order.externalOrderId, action);
}
