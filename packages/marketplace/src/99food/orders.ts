import type {
  AdapterCallContext,
  CancellationRequestInput,
  OutboundOrderRef,
  OutboundResult,
  StatusFacts,
  StatusStep,
} from "../core/adapter";
import type { MarketplaceDeliveredBy } from "../core/types";
import type { NinetyNineFoodFields } from "./client";
import type { NinetyNineFoodReasonCode } from "./copy";
import { ninetyNineFoodStoreCall } from "./token";

/**
 * What the store tells 99Food about an order (FUT-7708): confirm, cancel,
 * ready, delivered and finish, each `POST /v1/order/order/<call>` as the store.
 *
 * - The steps go in order, with none skipped: confirm, then ready; then the
 *   store's own delivery is `delivered` and a pickup `finish`. An order 99Food
 *   delivers ends at `ready` for the store.
 * - Each answer is the outcome: no later event is waited for.
 *
 * No answer of these calls was ever recorded. What an errno means here is what
 * 99Food's docs say of it, and where they say nothing the comment says so.
 */

type OrderCall = "confirm" | "cancel" | "ready" | "delivered" | "finish";

/** Our side, not 99Food's judgement of the order: a malformed call, an order of another store, an interface the app may not use. */
const OUR_SIDE: ReadonlySet<number> = new Set([10002, 10050, 12005]);
/** "Rejected the request or returned an error": the two are not told apart, and a repeat does no harm. */
const TRANSACTION_FAILED = 12007;

/** The order's own errnos (no such order, a status that forbids the call): asking again answers the same. */
const aboutTheOrder = (errno: number): boolean => errno >= 12000 && errno <= 12999 && errno !== TRANSACTION_FAILED;

/** An errno that is not about our access (`./token.ts` judges those). One the docs do not list is a retry. */
export function judged(errno: number, message: string): OutboundResult {
  const said = `99Food errno ${errno}: ${message}`;
  if (OUR_SIDE.has(errno)) return { kind: "refused", status: 0, message: said, own: true };
  return aboutTheOrder(errno) ? { kind: "refused", status: 200, message: said } : { kind: "retry", reason: said };
}

/**
 * Make one call that acts on an order: `POST /v1/order/<group>/<call>`, the
 * five above under `order`. Never throws.
 */
export async function orderCall(
  ctx: AdapterCallContext,
  order: Pick<OutboundOrderRef, "externalOrderId">,
  call: string,
  fields: NinetyNineFoodFields = {},
  group: "order" | "apply" = "order",
): Promise<OutboundResult> {
  // 99Food takes the id as an integer, past 2^53.
  if (!/^[1-9]\d*$/.test(order.externalOrderId)) {
    return { kind: "refused", status: 0, message: "the 99Food order id is not a number", own: true };
  }
  const answer = await ninetyNineFoodStoreCall(ctx, {
    method: "POST",
    path: `/v1/order/${group}/${call}`,
    fields: { order_id: BigInt(order.externalOrderId), ...fields },
  });
  if (answer.kind === "errno") return judged(answer.errno, answer.message);
  if (answer.kind !== "ok") return answer;
  // `data` is "the result of confirming / canceling the order": a false one is a no.
  return answer.data === false ? { kind: "refused", status: 200, message: `99Food answered false to ${call}` } : { kind: "accepted" };
}

/** The store accepted the order. The call takes no preparation time. */
export const ninetyNineFoodConfirm = (ctx: AdapterCallContext, order: OutboundOrderRef): Promise<OutboundResult> => orderCall(ctx, order, "confirm");

/**
 * The store cancels or refuses the order. `reason` is optional at 99Food but
 * asked for, and never blank with 1080 ("other"): the label goes when the store wrote nothing.
 */
export const ninetyNineFoodCancel = (ctx: AdapterCallContext, order: OutboundOrderRef, input: CancellationRequestInput): Promise<OutboundResult> =>
  orderCall(ctx, order, "cancel", { reason_id: Number(input.reason.code), reason: input.text.trim() || input.reason.label });

/** The reasons only the store's own delivery has: no courier, out of the area, a risky one. */
const STORE_DELIVERY_ONLY: ReadonlySet<string> = new Set<NinetyNineFoodReasonCode>(["1060", "1071", "1072"]);

/** Whether 99Food takes this reason for an order carried by `deliveredBy` (null: a pickup). */
export const ninetyNineFoodReasonApplies = (code: string, deliveredBy: MarketplaceDeliveredBy | null): boolean =>
  deliveredBy === "MERCHANT" || !STORE_DELIVERY_ONLY.has(code);

/** The call a step is, or null when 99Food takes none: it has no dispatch, and hands its own deliveries over itself. */
function callOf({ step, deliveredBy }: StatusFacts): OrderCall | null {
  if (step === "READY") return "ready";
  if (step !== "HANDED_OVER" || deliveredBy === "MARKETPLACE") return null;
  return deliveredBy === "MERCHANT" ? "delivered" : "finish";
}

export const ninetyNineFoodStatusSupported = (facts: StatusFacts): boolean => callOf(facts) !== null;

/** `delivered` and `finish` follow `ready`. */
export const ninetyNineFoodStatusPrerequisite = (facts: StatusFacts): StatusStep | null => (facts.step === "HANDED_OVER" ? "READY" : null);

/** Tell 99Food the order reached a step. */
export async function ninetyNineFoodInformStatus(
  ctx: AdapterCallContext,
  order: OutboundOrderRef,
  facts: StatusFacts,
): Promise<OutboundResult | { kind: "unsupported" }> {
  const call = callOf(facts);
  return call === null ? { kind: "unsupported" } : orderCall(ctx, order, call);
}
