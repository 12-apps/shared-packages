import type { AdapterCallContext, OutboundResult } from "../core/adapter";
import type {
  DisputeAnswer,
  DisputeAnswerResult,
  DisputeReason,
  MarketplaceDisputeApi,
  NormalizedDisputeOpened,
} from "../core/dispute-port";
import { firstString, pick } from "../core/payload-read";
import type { NinetyNineFoodAdapterCopy } from "./copy";
import { judged, orderCall } from "./orders";
import { ninetyNineFoodStoreCall } from "./token";

/**
 * A 99Food customer asks to cancel an order in progress (FUT-7710):
 * `orderCancelApply` opens a dispute, and the store's answer is
 * `POST /v1/order/apply/cancel`.
 *
 * - The request is resent every 2 minutes until it is answered, with the same
 *   `apply_id`; unanswered for 5 minutes, 99Food refuses it.
 * - No event says how a request ended. An agreed one is followed by
 *   `orderCancel`, which is what cancels the order.
 *
 * No real request was ever recorded: the shapes are the docs' examples.
 */

/** The webhook page says 5 minutes and the settings page 10: the shorter one counts. */
const ANSWER_WINDOW_MS = 5 * 60_000;

/** Our code for "no reason": 99Food listed none. Never sent. */
const NO_REASON = "NO_REASON_LISTED";

/** The words a customer's request needs. */
export type NinetyNineFoodCancelRequestCopy = Pick<NinetyNineFoodAdapterCopy, "refusalReasonLabels" | "refusalWithoutReason">;

/** 99Food's reasons for a refusal, each once, as its own text (what goes back) and in the store's language. Never empty. */
function refusalReasons(data: unknown, copy: NinetyNineFoodCancelRequestCopy): DisputeReason[] {
  const listed = pick(data, "reason_list");
  const texts = (Array.isArray(listed) ? listed : [])
    .map((entry) => pick(entry, "reason"))
    .filter((text): text is string => typeof text === "string" && text.trim() !== "");
  if (texts.length === 0) return [{ code: NO_REASON, description: copy.refusalWithoutReason }];
  const labels = new Map<string, string>(Object.entries(copy.refusalReasonLabels));
  return [...new Set(texts)].map((text) => ({ code: text, description: labels.get(text.trim().toLowerCase()) ?? text }));
}

/** The request `orderCancelApply` carries, or null when it names none that could be answered. */
export function ninetyNineFoodCancelRequest(data: unknown, copy: NinetyNineFoodCancelRequestCopy): NormalizedDisputeOpened | null {
  const disputeId = firstString(data, [["apply_id"]]);
  if (!disputeId) return null;
  return {
    disputeId,
    action: "CANCELLATION",
    handshakeType: null,
    reason: null,
    message: firstString(data, [["apply_reason"]]),
    evidenceUrls: [],
    items: [],
    requestedAmountCents: null,
    expiresAt: null,
    answerWindowMs: ANSWER_WINDOW_MS,
    openedAt: null,
    timeoutAction: "REJECT_CANCELLATION",
    alternatives: [],
    rejectReasons: refusalReasons(data, copy),
    acceptReasons: [],
  };
}

/** The store's answer. 99Food offers no alternative, so none can be kept to send. */
async function answerRequest(
  ctx: AdapterCallContext,
  target: { externalOrderId: string; disputeId: string },
  answer: DisputeAnswer,
): Promise<DisputeAnswerResult> {
  if (answer.kind === "ALTERNATIVE" || !/^[1-9]\d*$/.test(target.disputeId)) {
    return { kind: "refused", status: 0, message: "not an answer 99Food takes", code: "UNSUPPORTED" };
  }
  const asked = { apply_id: BigInt(target.disputeId), agree: answer.kind === "ACCEPT" };
  const fields = answer.kind === "REJECT" && answer.reasonCode !== NO_REASON ? { ...asked, reason: answer.reasonCode } : asked;
  const result = await orderCall(ctx, target, "cancel", fields, "apply");
  if (result.kind !== "refused") return result;
  return { kind: "refused", status: result.status, message: result.message, code: "REFUSED" };
}

export const ninetyNineFoodDisputes: MarketplaceDisputeApi = { answer: answerRequest, announcesSettlement: false };

/**
 * Ask 99Food for the customers' requests to cancel: it asks no store that did
 * not say so. The call takes the two answers together and has no default, so
 * the refund one says no until its requests can be answered here (FUT-7711).
 * Repeating it changes nothing; 99Food takes one a minute per store.
 */
export async function ninetyNineFoodAskForRequests(ctx: AdapterCallContext): Promise<OutboundResult> {
  const answer = await ninetyNineFoodStoreCall(ctx, {
    method: "POST",
    path: "/v1/shop/apply/set",
    fields: { receive_cancel_apply: 1, receive_refund_apply: 0 },
  });
  if (answer.kind === "errno") return judged(answer.errno, answer.message);
  return answer.kind === "ok" ? { kind: "accepted" } : answer;
}
