import type { AdapterCallContext, MarketplaceHttp } from "./adapter";
import type { DisputeOutcome, MarketplaceDisputeChange, MarketplaceDisputeDelegate } from "./dispute-port";
import { disputeTable, type DisputeRow } from "./dispute-store";
import type { EngineContext } from "./ports";
import type { NormalizedEvent } from "./types";

/**
 * How a dispute ends here when its marketplace never says how it ended
 * (FUT-7710, `disputes.announcesSettlement: false`): on the answer the
 * marketplace accepted, or at the dispute's own deadline. A marketplace that
 * announces the end is left to its announcement.
 */

/** An answer sent just before the deadline may still wait for its reply: the job closes that one, the sweep only a job that died. */
const ANSWER_IN_FLIGHT_MS = 60_000;

/** At most this many expired disputes per pass: the next minute takes the rest. */
const EXPIRY_BATCH = 100;

/** Tell the host after the commit; a throw is logged and changes nothing. */
export async function tellHost(ctx: EngineContext, clientId: string, orderId: string, change: MarketplaceDisputeChange): Promise<void> {
  ctx.ports.publishChanged(clientId);
  const hook = ctx.ports.order.onDispute;
  if (!hook) return;
  try {
    await hook.call(ctx.ports.order, clientId, orderId, change);
  } catch (error) {
    ctx.ports.logger.error(`marketplace.dispute: the host's onDispute failed for order ${orderId}`, error);
  }
}

/**
 * The event with the dates that only its arrival gives: a dispute whose
 * marketplace states how LONG the store has (`answerWindowMs`) is dated from
 * the moment its first delivery arrived here, never from a later attempt.
 */
export function withAnswerDeadline(event: NormalizedEvent, arrivedAt: Date): NormalizedEvent {
  if (event.dispute?.kind !== "opened") return event;
  const { answerWindowMs, ...dispute } = event.dispute.dispute;
  if (answerWindowMs === undefined) return event;
  const expiresAt = new Date(arrivedAt.getTime() + answerWindowMs);
  return { ...event, dispute: { kind: "opened", dispute: { ...dispute, openedAt: dispute.openedAt ?? arrivedAt, expiresAt } } };
}

/** Whether the engine ends this marketplace's disputes itself. */
export function endsHere(ctx: EngineContext, provider: string): boolean {
  return ctx.registry.get(provider)?.disputes?.announcesSettlement === false;
}

/** The deadline an answer must beat; null when the marketplace judges it by itself. */
export function answerDeadline(ctx: EngineContext, row: DisputeRow): Date | null {
  return endsHere(ctx, row.provider) ? row.expiresAt : null;
}

export function isPast(ctx: EngineContext, deadline: Date | null): boolean {
  return deadline !== null && ctx.ports.clock.now().getTime() >= deadline.getTime();
}

/** The host's HTTP client, sending nothing once the deadline passed: an answer that waited for a token is late too. */
export function httpUntil(ctx: EngineContext, deadline: Date | null): AdapterCallContext["http"] {
  const { http } = ctx.ports;
  if (deadline === null) return http;
  const guarded: MarketplaceHttp = async (request) => {
    if (isPast(ctx, deadline)) throw new Error("the time to answer is over");
    return http(request);
  };
  return guarded;
}

/** What the store's own accepted answer closes the dispute as. */
export function outcomeOfAnswer(row: DisputeRow): DisputeOutcome {
  if (row.answer === "ACCEPT") return "ACCEPTED";
  return row.answer === "REJECT" ? "REJECTED" : "ALTERNATIVE_REPLIED";
}

/**
 * Close a dispute from the status it was read in, and tell the host. Of the
 * job and the sweep, or of two workers, one closes it: the host hears it once.
 */
export async function closeDispute(ctx: EngineContext, table: MarketplaceDisputeDelegate, row: DisputeRow, outcome: DisputeOutcome): Promise<boolean> {
  const closed = await table.updateMany({
    // `answeredAt` too: an answer given after this row was read is another answer.
    where: { id: row.id, status: row.status, answeredAt: row.answeredAt },
    data: { status: "SETTLED", settlement: outcome, settledAt: ctx.ports.clock.now() },
  });
  if (closed.count === 0) return false;
  await tellHost(ctx, row.clientId, row.orderId, { kind: "settled", disputeId: row.disputeId });
  return true;
}

/**
 * The minute sweep's dispute pass: close as EXPIRED each dispute past its
 * deadline that nobody else will close. One read, bounded, and none when every
 * marketplace announces its own settlements.
 */
export async function expireDisputes(ctx: EngineContext, now: Date): Promise<number> {
  const providers = ctx.registry.providers().filter((provider) => endsHere(ctx, provider));
  const table = providers.length > 0 ? await disputeTable(ctx) : null;
  if (!table) return 0;
  const rows = (await table.findMany({
    where: {
      provider: { in: providers },
      OR: [
        { status: "OPEN", expiresAt: { lt: now } },
        { status: "SENDING", expiresAt: { lt: new Date(now.getTime() - ANSWER_IN_FLIGHT_MS) } },
      ],
    },
    orderBy: { expiresAt: "asc" },
    take: EXPIRY_BATCH,
  })) as DisputeRow[];
  let expired = 0;
  for (const row of rows) if (await closeDispute(ctx, table, row, "EXPIRED")) expired += 1;
  if (expired > 0) ctx.ports.logger.info(`marketplace.dispute: ${expired} dispute(s) closed at the deadline, unanswered`);
  return expired;
}
