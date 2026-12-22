import type { DisputeAnswer, DisputeReason, NormalizedDisputeOpened } from "../core/dispute-port";
import { firstString, httpsUrls, pick } from "../core/payload-read";
import type { NinetyNineFoodFields } from "./client";
import type { NinetyNineFoodAdapterCopy, NinetyNineFoodRefundReason } from "./copy";

/**
 * A 99Food customer asks for a refund (FUT-7711): `orderRefundApply` opens a
 * dispute, and the store's answer is `POST /v1/order/apply/refund`
 * (`./cancel-requests.ts` sends both kinds).
 *
 * - The request is resent every hour, 25 times, with the same `apply_id`;
 *   unanswered for 24 hours, 99Food AGREES to it. A request to cancel is the
 *   opposite: silence refuses it.
 * - It names no amount and no items, so none is shown.
 * - A refusal carries the reason's id and 99Food's own text for it.
 *
 * No real request was ever recorded: the shapes are the docs' examples.
 */

const ANSWER_WINDOW_MS = 24 * 60 * 60_000;

/** 99Food may give a refund and a cancellation of one order the same `apply_id`: the prefix keeps them two disputes. */
const REFUND = "refund:";

/** The docs' reasons, in 99Food's own text. */
const DOCUMENTED: Readonly<Record<NinetyNineFoodRefundReason, string>> = {
  430001: "Communication with user redo a Delivery",
  430002: "Communication with user replace with others",
  430003: "The merchandise already give courier",
  430004: "Courier sent miss",
  430005: "User misunderstands",
  430006: "I just want refund a part",
  430007: "Missing user information",
  430008: "Other",
};

/** What is offered when 99Food lists no reason that can be sent: with none, the store could not refuse. */
const OTHER: NinetyNineFoodRefundReason = "430008";

/** The store's no, with its reason. */
export type Refusal = Extract<DisputeAnswer, { kind: "REJECT" }>;

/** The words a customer's request for a refund needs. */
export type NinetyNineFoodRefundRequestCopy = Pick<NinetyNineFoodAdapterCopy, "refundReasonLabels">;

const isDocumented = (code: string): code is NinetyNineFoodRefundReason => Object.hasOwn(DOCUMENTED, code);

/** One reason in the store's language. An id we do not know, or whose text is not the docs', is shown as sent. */
function reasonOf(code: string, text: string, copy: NinetyNineFoodRefundRequestCopy): DisputeReason {
  const known = isDocumented(code) && DOCUMENTED[code] === text;
  return { code, description: known ? copy.refundReasonLabels[code] : text, text };
}

/** The reasons a refusal may carry, each id once. Never empty. */
function refusalReasons(data: unknown, copy: NinetyNineFoodRefundRequestCopy): DisputeReason[] {
  const listed = pick(data, "base_reason_list");
  const reasons = new Map<string, DisputeReason>();
  for (const entry of Array.isArray(listed) ? listed : []) {
    const code = firstString(entry, [["base_reason_id"]]);
    const text = firstString(entry, [["base_reason"]]);
    if (code && text && !reasons.has(code)) reasons.set(code, reasonOf(code, text, copy));
  }
  return reasons.size > 0 ? [...reasons.values()] : [reasonOf(OTHER, DOCUMENTED[OTHER], copy)];
}

/** The request `orderRefundApply` carries, or null when it names none that could be answered. */
export function ninetyNineFoodRefundRequest(data: unknown, copy: NinetyNineFoodRefundRequestCopy): NormalizedDisputeOpened | null {
  const applyId = firstString(data, [["apply_id"]]);
  if (!applyId) return null;
  return {
    disputeId: `${REFUND}${applyId}`,
    action: "REFUND",
    handshakeType: null,
    reason: null,
    message: firstString(data, [["apply_reason"]]),
    evidenceUrls: httpsUrls(pick(data, "images")),
    items: [],
    requestedAmountCents: null,
    expiresAt: null,
    answerWindowMs: ANSWER_WINDOW_MS,
    openedAt: null,
    timeoutAction: "ACCEPT_CANCELLATION",
    alternatives: [],
    rejectReasons: refusalReasons(data, copy),
    acceptReasons: [],
  };
}

/** The `apply_id` of a refund's dispute; null for a request to cancel. */
export function refundApplyId(disputeId: string): string | null {
  return disputeId.startsWith(REFUND) ? disputeId.slice(REFUND.length) : null;
}

/** What a refusal of a refund says: 99Food requires both. */
export function refundRefusal(answer: Refusal): NinetyNineFoodFields {
  return { base_reason_id: answer.reasonCode, base_reason: answer.reasonText ?? answer.reasonCode };
}
