import type { DisputeAlternative, MarketplaceDisputeChange, NormalizedDisputeOpened, NormalizedDisputeSettled } from "./dispute-port";
import {
  MARKETPLACE_DISPUTE_ANSWER_JOB,
  alternativesOf,
  disputeTable,
  disputeView,
  findDispute,
  reasonsOf,
  type DisputeRow,
  type MarketplaceDisputeView,
} from "./dispute-store";
import { deferInboxEvent, settleInboxEvent } from "./inbox";
import type { DeliveryOutcome } from "./pipeline";
import type { EngineContext } from "./ports";
import type { NormalizedEvent } from "./types";

export type { MarketplaceDisputeChange } from "./dispute-port";

/**
 * A marketplace's disputes (FUT-6099), the engine's half: the event that opens
 * or closes one is kept per order, and the store's answer is claimed here and
 * sent by the `marketplace.dispute-answer` job, never inside the request.
 *
 * A dispute never touches the order or its acceptance: it may arrive for an
 * order in any state (delivered, in preparation, late), and what the store
 * does about it is an answer to the marketplace, not a move of the order.
 */

/** The answer a person gives, before the engine judges it. */
export type DisputeAnswerInput =
  | { kind: "ACCEPT" }
  | { kind: "REJECT"; reasonCode: string }
  | { kind: "ALTERNATIVE"; alternativeId: string; amountCents?: number | null; minutes?: number | null };

/** Why an answer is refused locally, before anything is queued. */
export type DisputeRefusalCode =
  | "NOT_FOUND"
  | "ALREADY_ANSWERED"
  | "EXPIRED"
  | "UNSUPPORTED"
  | "INVALID_REASON"
  | "INVALID_ALTERNATIVE"
  | "INVALID_AMOUNT"
  | "INVALID_MINUTES";

export type AnswerDisputeResult =
  | { kind: "queued"; dispute: MarketplaceDisputeView }
  | { kind: "refused"; code: DisputeRefusalCode };

interface HeldOrder {
  orderId: string;
}

/** The order the event names, as the engine holds it. */
async function heldOrder(ctx: EngineContext, clientId: string, event: NormalizedEvent): Promise<HeldOrder | null> {
  const db = await ctx.ports.db();
  return (await db.marketplaceAcceptance.findFirst({
    where: { clientId, provider: event.provider, externalOrderId: event.externalOrderId },
    select: { orderId: true },
  })) as HeldOrder | null;
}

/** Tell the host after the commit; a throw is logged and changes nothing. */
async function tellHost(ctx: EngineContext, clientId: string, orderId: string, change: MarketplaceDisputeChange): Promise<void> {
  ctx.ports.publishChanged(clientId);
  const hook = ctx.ports.order.onDispute;
  if (!hook) return;
  try {
    await hook.call(ctx.ports.order, clientId, orderId, change);
  } catch (error) {
    ctx.ports.logger.error(`marketplace.dispute: the host's onDispute failed for order ${orderId}`, error);
  }
}

function openedData(clientId: string, orderId: string, event: NormalizedEvent, dispute: NormalizedDisputeOpened, now: Date) {
  return {
    clientId,
    orderId,
    provider: event.provider,
    externalOrderId: event.externalOrderId,
    disputeId: dispute.disputeId,
    status: "OPEN",
    action: dispute.action,
    handshakeType: dispute.handshakeType,
    reason: dispute.reason,
    message: dispute.message,
    evidences: dispute.evidenceUrls,
    items: dispute.items,
    requestedAmountCents: dispute.requestedAmountCents,
    expiresAt: dispute.expiresAt,
    openedAt: dispute.openedAt ?? now,
    timeoutAction: dispute.timeoutAction,
    alternatives: dispute.alternatives,
    rejectReasons: dispute.rejectReasons,
    acceptReasons: dispute.acceptReasons,
  };
}

/** Keep an opened dispute once: a second event for the same dispute changes nothing. */
async function keepOpened(
  ctx: EngineContext,
  clientId: string,
  order: HeldOrder,
  event: NormalizedEvent,
  dispute: NormalizedDisputeOpened,
): Promise<"opened" | "unchanged"> {
  const table = await disputeTable(ctx);
  if (!table) throw new Error("marketplace disputes need migration 20261203190000_marketplace_disputes");
  const existing = await table.findFirst({ where: { provider: event.provider, disputeId: dispute.disputeId } });
  if (existing) return "unchanged";
  await table.create({ data: openedData(clientId, order.orderId, event, dispute, ctx.ports.clock.now()) });
  return "opened";
}

/** Close a kept dispute with the marketplace's outcome; null when it is not kept (yet). */
async function keepSettled(
  ctx: EngineContext,
  clientId: string,
  event: NormalizedEvent,
  settlement: NormalizedDisputeSettled,
): Promise<{ orderId: string; changed: boolean } | null> {
  const table = await disputeTable(ctx);
  const row = table ? await findDispute(table, clientId, settlement.disputeId) : null;
  if (!table || !row || row.provider !== event.provider) return null;
  if (row.status === "SETTLED") return { orderId: row.orderId, changed: false };
  await table.updateMany({
    where: { id: row.id },
    data: {
      status: "SETTLED",
      settlement: settlement.outcome,
      settledAt: settlement.at ?? ctx.ports.clock.now(),
      settledAmountCents: settlement.amountCents,
    },
  });
  return { orderId: row.orderId, changed: true };
}

async function deferred(ctx: EngineContext, inboxId: string, reason: string): Promise<DeliveryOutcome> {
  await deferInboxEvent(ctx, inboxId, reason);
  return { kind: "ignored", reason };
}

/**
 * Act on a dispute event (HSD / HSS): kept, the inbox row PROCESSED, the host
 * told. One that outran its order, or a close that outran its open, waits
 * PENDING for the reconcile pass.
 */
export async function applyDisputeEvent(
  ctx: EngineContext,
  inboxId: string,
  clientId: string,
  event: NormalizedEvent,
): Promise<DeliveryOutcome | null> {
  const dispute = event.dispute;
  if (!dispute || !event.externalOrderId) return null;
  if (dispute.kind === "settled") {
    const settled = await keepSettled(ctx, clientId, event, dispute.settlement);
    if (!settled) return deferred(ctx, inboxId, "settlement before its dispute");
    await settleInboxEvent(ctx, inboxId, "PROCESSED");
    const disputeId = dispute.settlement.disputeId;
    if (settled.changed) await tellHost(ctx, clientId, settled.orderId, { kind: "settled", disputeId });
    return { kind: "dispute", orderId: settled.orderId, disputeId, change: settled.changed ? "settled" : "unchanged" };
  }
  const order = await heldOrder(ctx, clientId, event);
  if (!order) return deferred(ctx, inboxId, "dispute before its order");
  const change = await keepOpened(ctx, clientId, order, event, dispute.dispute);
  await settleInboxEvent(ctx, inboxId, "PROCESSED");
  const disputeId = dispute.dispute.disputeId;
  if (change === "opened") await tellHost(ctx, clientId, order.orderId, { kind: "opened", disputeId });
  return { kind: "dispute", orderId: order.orderId, disputeId, change };
}

/** The columns an answer stamps. */
interface AnswerColumns {
  answer: "ACCEPT" | "REJECT" | "ALTERNATIVE";
  answerReasonCode: string | null;
  answerAlternativeId: string | null;
  answerAmountCents: number | null;
  answerMinutes: number | null;
}

const NONE = { answerReasonCode: null, answerAlternativeId: null, answerAmountCents: null, answerMinutes: null };

function isPositiveInteger(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

/** An alternative's amount or minutes, judged against what the marketplace allows. */
function judgeAlternative(
  alternative: DisputeAlternative,
  input: { amountCents?: number | null; minutes?: number | null },
): AnswerColumns | DisputeRefusalCode {
  const base = { ...NONE, answer: "ALTERNATIVE" as const, answerAlternativeId: alternative.id };
  if (alternative.type === "ADDITIONAL_TIME") {
    const minutes = input.minutes;
    if (!isPositiveInteger(minutes)) return "INVALID_MINUTES";
    if (alternative.allowedMinutes.length > 0 && !alternative.allowedMinutes.includes(minutes)) return "INVALID_MINUTES";
    return { ...base, answerMinutes: minutes };
  }
  const amount = input.amountCents;
  if (!isPositiveInteger(amount)) return "INVALID_AMOUNT";
  if (alternative.maxAmountCents !== null && amount > alternative.maxAmountCents) return "INVALID_AMOUNT";
  return { ...base, answerAmountCents: amount };
}

/** The person's answer against what the marketplace sent for this dispute. */
function judgeAnswer(row: DisputeRow, input: DisputeAnswerInput): AnswerColumns | DisputeRefusalCode {
  if (input.kind === "ACCEPT") {
    // No reason from the person (D5, owner 2026-12-03); the first the marketplace lists, when it lists any (R16).
    return { ...NONE, answer: "ACCEPT", answerReasonCode: reasonsOf(row.acceptReasons)[0]?.code ?? null };
  }
  if (input.kind === "REJECT") {
    const known = reasonsOf(row.rejectReasons).some((reason) => reason.code === input.reasonCode);
    return known ? { ...NONE, answer: "REJECT", answerReasonCode: input.reasonCode } : "INVALID_REASON";
  }
  const alternative = alternativesOf(row.alternatives).find((entry) => entry.id === input.alternativeId);
  return alternative ? judgeAlternative(alternative, input) : "INVALID_ALTERNATIVE";
}

/** Why this dispute takes no answer now, or null. */
function closedFor(ctx: EngineContext, row: DisputeRow, now: Date): DisputeRefusalCode | null {
  if (row.status !== "OPEN") return "ALREADY_ANSWERED";
  if (row.expiresAt !== null && now.getTime() >= row.expiresAt.getTime()) return "EXPIRED";
  return ctx.registry.get(row.provider)?.disputes ? null : "UNSUPPORTED";
}

/** Queue the send; a refused enqueue is the outbound sweep's to re-queue. */
export async function enqueueDisputeAnswer(ctx: EngineContext, row: { clientId: string; disputeId: string }, key: string): Promise<boolean> {
  const outcome = await ctx.ports.enqueue.enqueue(
    MARKETPLACE_DISPUTE_ANSWER_JOB,
    { clientId: row.clientId, disputeId: row.disputeId },
    { dedupeKey: `${MARKETPLACE_DISPUTE_ANSWER_JOB}:${row.disputeId}:${key}` },
  );
  if (!outcome.enqueued) {
    ctx.ports.logger.warn(`${MARKETPLACE_DISPUTE_ANSWER_JOB}: dispute ${row.disputeId} not queued; the sweep re-queues it` + (outcome.reason ? ` (${outcome.reason})` : ""));
  }
  return outcome.enqueued;
}

/**
 * The store answers one dispute: judged against what the marketplace sent,
 * claimed (OPEN → SENDING, so two tablets never both answer) and queued. No
 * call to the marketplace here; the job sends it.
 */
export async function answerDispute(
  ctx: EngineContext,
  input: { clientId: string; disputeId: string; orderId?: string; answer: DisputeAnswerInput; now?: Date },
): Promise<AnswerDisputeResult> {
  const now = input.now ?? ctx.ports.clock.now();
  const table = await disputeTable(ctx);
  const row = table ? await findDispute(table, input.clientId, input.disputeId, input.orderId) : null;
  if (!table || !row) return { kind: "refused", code: "NOT_FOUND" };
  const closed = closedFor(ctx, row, now);
  if (closed) return { kind: "refused", code: closed };
  const judged = judgeAnswer(row, input.answer);
  if (typeof judged === "string") return { kind: "refused", code: judged };
  const data = { ...judged, status: "SENDING", answeredAt: now, answerFailure: null };
  const claimed = await table.updateMany({ where: { id: row.id, status: "OPEN" }, data });
  if (claimed.count === 0) return { kind: "refused", code: "ALREADY_ANSWERED" };
  await enqueueDisputeAnswer(ctx, row, String(now.getTime()));
  ctx.ports.publishChanged(input.clientId);
  return { kind: "queued", dispute: disputeView({ ...row, ...data }) };
}
