import type {
  CategoryRemovalAction,
  CategoryRemovalInput,
  CategoryRemovalJobPayload,
  CategoryRemovalResult,
  CategoryRemovalRow,
  CategoryRemovalView,
} from "./category-removal-port";
import { removalCallsOf, removalHost, type RemovalHost } from "./category-removal-store";
import { MARKETPLACE_CATEGORIES_JOB } from "./category-sync";
import type { EngineContext } from "./ports";
import type { MarketplaceProvider } from "./types";

/**
 * Asking for a category's removal, or for its return (FUT-7685). The record is
 * written first and carries the marketplace's id, with no foreign key: a purge
 * of the host's category takes the engine's category row with it, and the
 * record still says what to remove.
 */

const NOT_ENDED = { state: "SENDING", keptCode: null, failureCode: null, failureDetail: null, failedAt: null } as const;
/** A removal starts over: what an earlier one read is no reason to delete now. */
const ANEW = { removedAt: null, emptySince: null } as const;

type Outcome = CategoryRemovalResult["marketplaces"][number]["outcome"];
type Asked = Pick<CategoryRemovalRow, "id" | "clientId" | "provider" | "action" | "requestedAt">;

/** Queue one pass. `pass` tells apart the later passes of one ask. */
export async function queueRemoval(ctx: EngineContext, row: Asked, pass?: { key: string; delayMs?: number }): Promise<Outcome> {
  const { clientId, provider, action, requestedAt } = row;
  const payload: CategoryRemovalJobPayload = { clientId, provider, action, removalId: row.id, requestedAt: requestedAt.toISOString() };
  const ask = `${MARKETPLACE_CATEGORIES_JOB}:removal:${row.id}:${action}:${requestedAt.getTime()}`;
  const options = pass ? { dedupeKey: `${ask}:${pass.key}`, ...(pass.delayMs === undefined ? {} : { delayMs: pass.delayMs }) } : { dedupeKey: ask };
  const { enqueued, reason } = await ctx.ports.enqueue.enqueue(MARKETPLACE_CATEGORIES_JOB, payload, options);
  // Recorded all the same: the outbound sweep queues it again.
  if (!enqueued) ctx.ports.logger.warn(`${MARKETPLACE_CATEGORIES_JOB}: ${action} on ${provider} of ${clientId} was not queued (${reason ?? "no reason"})`);
  return enqueued ? "queued" : "not-queued";
}

/** Ask again on a record, for the same or the other action. */
export async function askAgain(ctx: EngineContext, { removals }: RemovalHost, row: CategoryRemovalRow, action: CategoryRemovalAction): Promise<Outcome> {
  const requestedAt = ctx.ports.clock.now();
  const anew = action === "REMOVE" ? ANEW : {};
  // Only over the ask that was read: a newer one stands, and has a job of its own.
  const { count } = await removals.updateMany({
    where: { id: row.id, action: row.action, requestedAt: row.requestedAt },
    data: { ...NOT_ENDED, ...anew, action, requestedAt },
  });
  if (count === 0) return "queued";
  ctx.ports.publishChanged(row.clientId);
  return queueRemoval(ctx, { ...row, action, requestedAt });
}

/** What a removal takes off: a marketplace category of the host's one. */
type Target = Pick<CategoryRemovalRow, "clientId" | "provider" | "hostCategoryId" | "externalId" | "name">;

async function record(ctx: EngineContext, { removals }: RemovalHost, { clientId, provider, hostCategoryId, externalId, name }: Target): Promise<Outcome> {
  const data = { clientId, provider, hostCategoryId, externalId, name, action: "REMOVE", requestedAt: ctx.ports.clock.now() };
  try {
    const row = (await removals.create({ data })) as CategoryRemovalRow;
    ctx.ports.publishChanged(clientId);
    return await queueRemoval(ctx, row);
  } catch (error) {
    // Asked twice at once: the other ask is on record, with its own job.
    if ((error as { code?: string }).code === "P2002") return "queued";
    throw error;
  }
}

const sameCategory = (a: Pick<Target, "provider" | "externalId">) => (b: Pick<Target, "provider" | "externalId">) =>
  a.provider === b.provider && a.externalId === b.externalId;

export async function removeCategory(ctx: EngineContext, { clientId, hostCategoryId, provider }: CategoryRemovalInput): Promise<CategoryRemovalResult> {
  const host = removalHost(ctx, await ctx.ports.db());
  if (!host) return { marketplaces: [] };
  const where = { clientId, hostCategoryId, ...(provider ? { provider } : {}) };
  const rows = (await host.rows.findMany({
    where: { ...where, externalId: { not: null } },
    select: { clientId: true, provider: true, hostCategoryId: true, externalId: true, name: true },
  })) as Target[];
  const known = (await host.removals.findMany({ where })) as CategoryRemovalRow[];
  // The engine's row may be gone (a purge) and the marketplace's category still there.
  const targets = [...rows, ...known.filter((row) => !row.removedAt && !rows.some(sameCategory(row)))];
  const marketplaces: CategoryRemovalResult["marketplaces"] = [];
  for (const target of targets) {
    const row = known.find(sameCategory(target));
    const ask = async (): Promise<Outcome> => {
      if (!removalCallsOf(ctx, target.provider)) return "unsupported";
      if (!row) return record(ctx, host, target);
      return row.action === "REMOVE" && row.state === "SENDING" ? "queued" : askAgain(ctx, host, row, "REMOVE");
    };
    marketplaces.push({ provider: target.provider, outcome: await ask() });
  }
  return { marketplaces };
}

export async function restoreCategory(ctx: EngineContext, { clientId, hostCategoryId, provider }: CategoryRemovalInput): Promise<CategoryRemovalResult> {
  const host = removalHost(ctx, await ctx.ports.db());
  if (!host) return { marketplaces: [] };
  const rows = (await host.removals.findMany({
    where: { clientId, hostCategoryId, ...(provider ? { provider } : {}), OR: [{ action: "REMOVE" }, { state: "FAILED" }] },
  })) as CategoryRemovalRow[];
  const marketplaces: CategoryRemovalResult["marketplaces"] = [];
  for (const row of rows) marketplaces.push({ provider: row.provider, outcome: await askAgain(ctx, host, row, "RESTORE") });
  return { marketplaces };
}

interface Connection {
  clientId: string;
  provider: MarketplaceProvider;
}

/** What follows something that already happened (a publish, a connection saved): it never throws. */
async function following(ctx: EngineContext, { clientId, provider }: Connection, act: (host: RemovalHost) => Promise<void>): Promise<void> {
  try {
    const host = removalHost(ctx, await ctx.ports.db());
    if (host) await act(host);
  } catch (error) {
    ctx.ports.logger.error(`${MARKETPLACE_CATEGORIES_JOB}: ${provider} of ${clientId}: its category removals could not be asked for`, error);
  }
}

/**
 * A publish stored or met a category on its way: bring its removal in line
 * with the store's menu as it is NOW. One archived while the publish was
 * creating it had no id to remove yet; one that is live again was restored and
 * nobody said so.
 */
export const followCategory = (ctx: EngineContext, { clientId, provider }: Connection, hostCategoryId: string): Promise<void> =>
  following(ctx, { clientId, provider }, async ({ port }) => {
    const live = (await port.list(clientId)).some(({ id }) => id === hostCategoryId);
    await (live ? restoreCategory : removeCategory)(ctx, { clientId, hostCategoryId, provider });
  });

/** What failed because the store was not connected, or was not answered. */
const failedOf = ({ clientId, provider }: Connection) => ({
  clientId,
  provider,
  state: "FAILED",
  failureCode: { in: ["NOT_CONNECTED", "CREDENTIALS", "UNANSWERED"] },
});

/**
 * The same ask with the queue down: recorded in two writes however many there
 * are, and queued by the outbound sweep. One enqueue each would hold whoever
 * waits for as long as every refusal takes.
 */
export const leaveFailedToTheSweep = (ctx: EngineContext, connection: Connection): Promise<void> =>
  following(ctx, connection, async ({ removals }) => {
    const requestedAt = ctx.ports.clock.now();
    const failed = failedOf(connection);
    const asked = [
      await removals.updateMany({ where: { ...failed, action: "REMOVE" }, data: { ...NOT_ENDED, ...ANEW, requestedAt } }),
      await removals.updateMany({ where: { ...failed, action: "RESTORE" }, data: { ...NOT_ENDED, requestedAt } }),
    ];
    if (asked.some(({ count }) => count > 0)) ctx.ports.publishChanged(connection.clientId);
  });

/** A connection came on: ask again for what failed because it was not. */
export const askFailedAgain = (ctx: EngineContext, { clientId, provider }: Connection): Promise<void> =>
  following(ctx, { clientId, provider }, async (host) => {
    const where = failedOf({ clientId, provider });
    for (const row of (await host.removals.findMany({ where })) as CategoryRemovalRow[]) await askAgain(ctx, host, row, row.action);
  });

export async function categoryRemovals(ctx: EngineContext, clientId: string): Promise<CategoryRemovalView[]> {
  const removals = (await ctx.ports.db()).marketplaceCatalogueCategoryRemoval;
  const rows = ((await removals?.findMany({ where: { clientId }, orderBy: { requestedAt: "desc" } })) ?? []) as CategoryRemovalRow[];
  return rows.map(({ provider, hostCategoryId, externalId, name, action, state, keptCode, failureCode, failureDetail, requestedAt, removedAt, failedAt }) => ({
    provider,
    hostCategoryId,
    externalId,
    name,
    action,
    state,
    keptCode,
    failureCode,
    failureDetail,
    requestedAt,
    removedAt,
    failedAt,
  }));
}
