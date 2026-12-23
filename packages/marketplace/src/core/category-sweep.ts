import { MARKETPLACE_CATEGORIES_JOB, categorySyncDedupeKey, type CategorySyncJobPayload, type CategorySyncRow } from "./category-sync";
import { categorySyncHost } from "./category-updates";
import type { EngineContext } from "./ports";
import { SWEPT_JOBS } from "./retry-wait";

/**
 * The outbound sweep's category half (FUT-7684), as `./catalogue-sweep.ts`
 * keeps the publications: an ask still SENDING past the job's own retry span
 * is queued again under a key of its own per pass; one a day old is FAILED,
 * so the host shows it and offers to ask again.
 */

/** Past this, the marketplace is not going to answer this ask. */
const CATEGORIES_GIVE_UP_MS = 24 * 60 * 60_000;

/** One pass: how many asks it queued again, and how many it gave up on. */
export async function sweepCategories(ctx: EngineContext, now: Date): Promise<{ requeued: number; givenUp: number }> {
  const host = categorySyncHost(ctx, await ctx.ports.db());
  if (!host) return { requeued: 0, givenUp: 0 };
  const stale = new Date(now.getTime() - SWEPT_JOBS.categories.sweepAgeMs);
  const giveUp = new Date(now.getTime() - CATEGORIES_GIVE_UP_MS);
  const late = (await host.asks.findMany({ where: { state: "SENDING", requestedAt: { lt: giveUp } } })) as CategorySyncRow[];
  let givenUp = 0;
  for (const { id, clientId, requestedAt } of late) {
    // Only the ask that was read: one answered or asked again meanwhile is not given up on.
    const { count } = await host.asks.updateMany({
      where: { id, state: "SENDING", requestedAt },
      data: { state: "FAILED", failureCode: "UNANSWERED", failureDetail: null, failedAt: now },
    });
    givenUp += count;
    if (count > 0) ctx.ports.publishChanged(clientId);
  }
  const owed = (await host.asks.findMany({ where: { state: "SENDING", requestedAt: { lt: stale, gte: giveUp } } })) as CategorySyncRow[];
  for (const { clientId, provider, requestedAt } of owed) {
    const payload: CategorySyncJobPayload = { clientId, provider, requestedAt: requestedAt.toISOString() };
    const dedupeKey = `${categorySyncDedupeKey({ clientId, provider, requestedAt })}:sweep:${now.getTime()}`;
    await ctx.ports.enqueue.enqueue(MARKETPLACE_CATEGORIES_JOB, payload, { dedupeKey });
  }
  return { requeued: owed.length, givenUp };
}
