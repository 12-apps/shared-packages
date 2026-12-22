import type { DisputeAnswer, DisputeAnswerResult, DisputeFailureCode, MarketplaceDisputeDelegate } from "./dispute-port";
import { answerDeadline, closeDispute, endsHere, httpUntil, isPast, outcomeOfAnswer } from "./dispute-close";
import { MARKETPLACE_DISPUTE_ANSWER_JOB, alternativesOf, disputeTable, findDispute, reasonsOf, type DisputeRow } from "./dispute-store";
import { enqueueDisputeAnswer } from "./disputes";
import { readOutboundConnection } from "./integration";
import type { EngineContext } from "./ports";
import { SWEPT_JOBS, waitThatFits } from "./retry-wait";

/**
 * The `marketplace.dispute-answer` job (FUT-6099): sends one claimed answer
 * and stamps what the marketplace said. Idempotent by the row: only a SENDING
 * row is sent, so a duplicate run calls nobody.
 */

/** The job's payload: identifiers only. */
export interface DisputeAnswerJobPayload {
  clientId: string;
  /** The marketplace's id for the dispute. */
  disputeId: string;
}

export type DisputeAnswerOutcome =
  | { kind: "skipped"; reason: string }
  | { kind: "answered" }
  | { kind: "failed"; code: DisputeFailureCode };

/** Thrown so the queue retries. */
export class DisputeAnswerRetryError extends Error {
  constructor(message: string, readonly retryAfterMs?: number) {
    super(message);
    this.name = "DisputeAnswerRetryError";
  }
}

/** A refusal with its reason, and the marketplace's own text for it when the dispute kept one. */
function refusalToSend(row: DisputeRow): DisputeAnswer | null {
  const reasonCode = row.answerReasonCode;
  if (!reasonCode) return null;
  const text = reasonsOf(row.rejectReasons).find((reason) => reason.code === reasonCode)?.text;
  return { kind: "REJECT", reasonCode, ...(text === undefined ? {} : { reasonText: text }) };
}

/** The kept answer, as the adapter sends it; null when the row no longer holds one it can send. */
function answerToSend(row: DisputeRow): DisputeAnswer | null {
  if (row.answer === "ACCEPT") return { kind: "ACCEPT", reasonCode: row.answerReasonCode };
  if (row.answer === "REJECT") return refusalToSend(row);
  const alternative = alternativesOf(row.alternatives).find((entry) => entry.id === row.answerAlternativeId);
  if (row.answer !== "ALTERNATIVE" || !alternative) return null;
  return { kind: "ALTERNATIVE", alternative, amountCents: row.answerAmountCents, minutes: row.answerMinutes };
}

/** Give the answer back: OPEN, with why, so a person answers again. */
async function giveBack(
  ctx: EngineContext,
  table: MarketplaceDisputeDelegate,
  row: DisputeRow,
  code: DisputeFailureCode,
): Promise<DisputeAnswerOutcome> {
  await table.updateMany({
    // `answeredAt` too: an answer given after this row was read is another answer.
    where: { id: row.id, status: "SENDING", answeredAt: row.answeredAt },
    data: {
      status: "OPEN",
      answerFailure: code,
      answer: null,
      answerReasonCode: null,
      answerAlternativeId: null,
      answerAmountCents: null,
      answerMinutes: null,
      answeredAt: null,
    },
  });
  ctx.ports.logger.warn(`${MARKETPLACE_DISPUTE_ANSWER_JOB}: dispute ${row.disputeId} not answered: ${code}`);
  ctx.ports.publishChanged(row.clientId);
  return { kind: "failed", code };
}

/**
 * The marketplace took the answer, or someone else's answer stands: ANSWERED
 * either way, until the marketplace says how it ended. One that never says so
 * is over now.
 */
async function stampAnswered(
  ctx: EngineContext,
  table: MarketplaceDisputeDelegate,
  row: DisputeRow,
  failure: DisputeFailureCode | null,
): Promise<DisputeAnswerOutcome> {
  if (endsHere(ctx, row.provider)) {
    await closeDispute(ctx, table, row, failure === null ? outcomeOfAnswer(row) : "OTHER");
    return { kind: "answered" };
  }
  await table.updateMany({ where: { id: row.id, status: "SENDING", answeredAt: row.answeredAt }, data: { status: "ANSWERED", answerFailure: failure } });
  ctx.ports.publishChanged(row.clientId);
  return { kind: "answered" };
}

/** How long the answer was worth sending when it was given; null when no deadline of ours stands. */
function answerWindow(ctx: EngineContext, row: DisputeRow): number | null {
  const deadline = answerDeadline(ctx, row);
  return deadline && row.answeredAt ? deadline.getTime() - row.answeredAt.getTime() : null;
}

/** What the marketplace's answer makes of the row. */
async function settleSend(
  ctx: EngineContext,
  table: MarketplaceDisputeDelegate,
  row: DisputeRow,
  result: DisputeAnswerResult,
  attempt: { attempt: number; maxAttempts: number },
): Promise<DisputeAnswerOutcome> {
  if (result.kind === "accepted") return stampAnswered(ctx, table, row, null);
  if (result.kind === "refused") {
    return result.code === "ALREADY_ANSWERED" ? stampAnswered(ctx, table, row, "ALREADY_ANSWERED") : giveBack(ctx, table, row, result.code);
  }
  if (attempt.attempt < attempt.maxAttempts) {
    const room = { job: SWEPT_JOBS.disputeAnswer, askedAt: row.answeredAt, windowMs: answerWindow(ctx, row) };
    const wait = waitThatFits(ctx, result.retryAfterMs, room, attempt);
    throw new DisputeAnswerRetryError(`dispute ${row.disputeId}: ${result.reason}`, wait);
  }
  return giveBack(ctx, table, row, "UNREACHABLE");
}

/** Run one send. Throws {@link DisputeAnswerRetryError} for a retryable answer before the last attempt. */
export async function runDisputeAnswer(
  ctx: EngineContext,
  payload: DisputeAnswerJobPayload,
  attempt: { attempt: number; maxAttempts: number },
): Promise<DisputeAnswerOutcome> {
  const table = await disputeTable(ctx);
  const row = table ? await findDispute(table, payload.clientId, payload.disputeId) : null;
  if (!table || !row || row.status !== "SENDING") return { kind: "skipped", reason: "no answer to send" };
  const deadline = answerDeadline(ctx, row);
  if (isPast(ctx, deadline)) {
    await closeDispute(ctx, table, row, "EXPIRED");
    return { kind: "skipped", reason: "its deadline passed" };
  }
  const api = ctx.registry.get(row.provider)?.disputes;
  const answer = answerToSend(row);
  if (!api || !answer) return giveBack(ctx, table, row, "UNSUPPORTED");
  const connection = await readOutboundConnection(ctx, row.clientId, row.provider).catch(() => null);
  if (!connection) return giveBack(ctx, table, row, "NOT_CONNECTED");
  const call = { http: httpUntil(ctx, deadline), tokens: ctx.tokens, now: ctx.ports.clock.now(), ...connection };
  const result = await api.answer(call, { externalOrderId: row.externalOrderId, disputeId: row.disputeId }, answer);
  return settleSend(ctx, table, row, result, attempt);
}

/** At most this many owed answers per pass: the next pass takes the rest. */
const SWEEP_BATCH = 100;

/** An answer still SENDING past this is owed: the job's three attempts are long over. */
const DISPUTE_STALE_MS = SWEPT_JOBS.disputeAnswer.sweepAgeMs;
/** Past this the marketplace has long settled it on its own clock: given back OPEN, UNREACHABLE. */
const DISPUTE_GIVE_UP_MS = 24 * 60 * 60_000;

/**
 * The outbound sweep's dispute pass: re-queue an answer still SENDING after
 * {@link DISPUTE_STALE_MS} (a refused enqueue, a dead process), under a key
 * of its own per pass; give one older than a day back.
 */
export async function sweepDisputes(ctx: EngineContext, now: Date): Promise<{ requeued: number; givenUp: number }> {
  const table = await disputeTable(ctx);
  if (!table) return { requeued: 0, givenUp: 0 };
  const stale = new Date(now.getTime() - DISPUTE_STALE_MS);
  const giveUp = new Date(now.getTime() - DISPUTE_GIVE_UP_MS);
  const rows = (await table.findMany({ where: { status: "SENDING", answeredAt: { lt: stale } }, orderBy: { answeredAt: "asc" }, take: SWEEP_BATCH })) as DisputeRow[];
  let requeued = 0;
  let givenUp = 0;
  for (const row of rows) {
    if (row.answeredAt !== null && row.answeredAt.getTime() < giveUp.getTime()) {
      await giveBack(ctx, table, row, "UNREACHABLE");
      givenUp += 1;
    } else if (await enqueueDisputeAnswer(ctx, row, `sweep:${now.getTime()}`)) requeued += 1;
  }
  return { requeued, givenUp };
}
