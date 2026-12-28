import { queueRemoval } from "./category-removal-asks";
import type { CategoryRemovalRow } from "./category-removal-port";
import { removalHost } from "./category-removal-store";
import { MARKETPLACE_CATEGORIES_JOB, categorySyncDedupeKey, type CategorySyncJobPayload, type CategorySyncRow } from "./category-sync";
import { categorySyncHost } from "./category-updates";
import type { EngineContext, MarketplaceDb } from "./ports";
import { SWEPT_JOBS } from "./retry-wait";

/**
 * The outbound sweep's category half (FUT-7684), as `./catalogue-sweep.ts`
 * keeps the publications: an ask still SENDING past the job's own retry span
 * is queued again under a key of its own per pass; one a day old is FAILED,
 * so the host shows it and offers to ask again. The removals (FUT-7685) are
 * kept the same way.
 */

/** Past this, the marketplace is not going to answer this ask. */
const CATEGORIES_GIVE_UP_MS = 24 * 60 * 60_000;

interface Swept {
  requeued: number;
  givenUp: number;
}

const NOTHING: Swept = { requeued: 0, givenUp: 0 };

/** What the two models of asks share. */
interface Asks {
  findMany(args: unknown): Promise<unknown[]>;
  updateMany(args: unknown): Promise<{ count: number }>;
}

async function sweepAsks<Row extends CategorySyncRow | CategoryRemovalRow>(ctx: EngineContext, asks: Asks, now: Date, queueAgain: (row: Row) => Promise<unknown>): Promise<Swept> {
  const stale = new Date(now.getTime() - SWEPT_JOBS.categories.sweepAgeMs);
  const giveUp = new Date(now.getTime() - CATEGORIES_GIVE_UP_MS);
  const late = (await asks.findMany({ where: { state: "SENDING", requestedAt: { lt: giveUp } } })) as Row[];
  let givenUp = 0;
  for (const { id, clientId, requestedAt } of late) {
    // Only the ask that was read: one answered or asked again meanwhile is not given up on.
    const { count } = await asks.updateMany({
      where: { id, state: "SENDING", requestedAt },
      data: { state: "FAILED", failureCode: "UNANSWERED", failureDetail: null, failedAt: now },
    });
    givenUp += count;
    if (count > 0) ctx.ports.publishChanged(clientId);
  }
  const owed = (await asks.findMany({ where: { state: "SENDING", requestedAt: { lt: stale, gte: giveUp } } })) as Row[];
  for (const row of owed) await queueAgain(row);
  return { requeued: owed.length, givenUp };
}

async function sweepNames(ctx: EngineContext, db: MarketplaceDb, now: Date): Promise<Swept> {
  const host = categorySyncHost(ctx, db);
  if (!host) return NOTHING;
  return sweepAsks(ctx, host.asks, now, ({ clientId, provider, requestedAt }: CategorySyncRow) => {
    const payload: CategorySyncJobPayload = { clientId, provider, requestedAt: requestedAt.toISOString() };
    const dedupeKey = `${categorySyncDedupeKey({ clientId, provider, requestedAt })}:sweep:${now.getTime()}`;
    return ctx.ports.enqueue.enqueue(MARKETPLACE_CATEGORIES_JOB, payload, { dedupeKey });
  });
}

async function sweepRemovals(ctx: EngineContext, db: MarketplaceDb, now: Date): Promise<Swept> {
  const host = removalHost(ctx, db);
  if (!host) return NOTHING;
  return sweepAsks(ctx, host.removals, now, (row: CategoryRemovalRow) => queueRemoval(ctx, row, { key: `sweep:${now.getTime()}` }));
}

/** One pass: how many asks it queued again, and how many it gave up on. */
export async function sweepCategories(ctx: EngineContext, now: Date): Promise<Swept> {
  const db = await ctx.ports.db();
  const names = await sweepNames(ctx, db, now);
  const removals = await sweepRemovals(ctx, db, now);
  return { requeued: names.requeued + removals.requeued, givenUp: names.givenUp + removals.givenUp };
}
