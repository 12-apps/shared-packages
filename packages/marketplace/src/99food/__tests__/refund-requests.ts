import { expect } from "vitest";

import type { MarketplaceHttpResponse } from "../../core/adapter";
import type { MarketplaceDisputeView } from "../../core/dispute-store";
import { TENANT, type Harness } from "../../__tests__/harness";
import { throughQueue } from "../../__tests__/waiting-queue";
import { MINUTE, SECOND, delivered, disputes, later, requestsPlatform, withOrder } from "./cancel-requests";
import { answer } from "./open-platform";

/**
 * What the suite of FUT-7711 adds to `cancel-requests`: 99Food answering
 * `order/apply/refund`, the refund event, and the refund among an order's
 * disputes.
 *
 * No real event and no real answer was ever recorded. The event is the example
 * of 99Food's docs (`orderRefundApply`, page 1981), the answer is page 1997's.
 */

export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
export const REFUND_PATH = "/v1/order/apply/refund";
/** 19 digits, above 2^53: as a JavaScript number the last ones change. */
export const REFUND_ID = "1152921654813328107";
export const OTHER_REFUND_ID = "1152921654813328109";
export const PHOTO = "https://user/missing/items/image.jpg";

/** The eight reasons of the docs' example, in its order. */
export const REFUND_REASONS: readonly (readonly [id: string, text: string])[] = [
  ["430001", "Communication with user redo a Delivery"],
  ["430002", "Communication with user replace with others"],
  ["430003", "The merchandise already give courier"],
  ["430004", "Courier sent miss"],
  ["430005", "User misunderstands"],
  ["430006", "I just want refund a part"],
  ["430007", "Missing user information"],
  ["430008", "Other"],
];
export const reasonList = (reasons: readonly (readonly [string, string])[] = REFUND_REASONS) =>
  reasons.map(([base_reason_id, base_reason]) => ({ base_reason_id, base_reason }));

type Scripted = MarketplaceHttpResponse | Error;

/** 7710's platform, with `order/apply/refund` answering from `refund` in order (the last repeats). */
export function refundsPlatform({ refund = [answer(0, "ok")], ...script }: Parameters<typeof requestsPlatform>[0] & { refund?: readonly Scripted[] } = {}) {
  const base = requestsPlatform(script);
  const http: typeof base.http = async (request) => {
    const otherwise = await base.http(request);
    if (new URL(request.url).pathname !== REFUND_PATH) return otherwise;
    const next = refund[Math.min(base.count(REFUND_PATH), refund.length) - 1]!;
    if (next instanceof Error) throw next;
    return next;
  };
  return { ...base, http };
}

/** `orderRefundApply`, the docs' example with `patch` over it. */
export const applyRefund = (h: Harness, patch: Record<string, unknown> = {}, to: Parameters<typeof delivered>[3] = {}) =>
  delivered(
    h,
    "orderRefundApply",
    { apply_reason: "missing items, I want to refund", images: [PHOTO], apply_id: REFUND_ID, base_reason_list: reasonList(), ...patch },
    to,
  );

/** An order whose customer asked for a refund. */
export async function refundRequested(http = refundsPlatform(), patch: Record<string, unknown> = {}) {
  const seat = await withOrder(http);
  expect(await applyRefund(seat.h, patch)).toMatchObject({ kind: "dispute", change: "opened" });
  return { ...seat, http };
}

/**
 * The order's refunds: the disputes silence agrees to. Read this way because
 * no row says which id the adapter gives a refund.
 */
export const refunds = async (h: Harness, orderId: string): Promise<MarketplaceDisputeView[]> =>
  (await disputes(h, orderId)).filter((view) => view.timeoutAction === "ACCEPT_CANCELLATION");

/** The order's only refund, as the screens read it. */
export async function refundOf(h: Harness, orderId: string): Promise<MarketplaceDisputeView> {
  const views = await refunds(h, orderId);
  expect(views).toHaveLength(1);
  return views[0]!;
}

/** The store answers one dispute. */
export const reply = (h: Harness, view: { disputeId: string }, said: { kind: "ACCEPT" } | { kind: "REJECT"; reasonCode: string }) =>
  h.engine.answerDispute({ clientId: TENANT, disputeId: view.disputeId, answer: said });
export const YES = { kind: "ACCEPT" } as const;
export const NO = { kind: "REJECT", reasonCode: "430001" } as const;

export const sendRefundOnce = (h: Harness, view: { disputeId: string }) =>
  h.engine.runDisputeAnswer({ clientId: TENANT, disputeId: view.disputeId }, { attempt: 1, maxAttempts: 3 });

/** The answer job of one dispute through its queue: three attempts, the clock moved by each wait. */
export async function answerSent(h: Harness, view: { disputeId: string }) {
  const from = h.clock.at.getTime();
  return throughQueue({
    backoffMs: 10 * SECOND,
    run: (attempt) => h.engine.runDisputeAnswer({ clientId: TENANT, disputeId: view.disputeId }, attempt),
    at: (ms) => h.setNow(new Date(from + ms)),
  });
}

/** The store answers and the job runs to its end. */
export async function answered(h: Harness, view: { disputeId: string }, said: Parameters<typeof reply>[2]) {
  expect(await reply(h, view, said)).toMatchObject({ kind: "queued" });
  return answerSent(h, view);
}

/** 99Food's 24 hours go by. */
export const dayGoesBy = (h: Harness): void => later(h, DAY + SECOND);
