import { storedCategories } from "./category-behind";
import { askAgain, categoryRemovals, queueRemoval, removeCategory, restoreCategory } from "./category-removal-asks";
import { LANDING_MS, dueOn, hostItemsOf, publicationsOf, publishAgain } from "./category-removal-items";
import type {
  CategoryItem,
  CategoryKeptCode,
  CategoryRemovalFailureCode,
  CategoryRemovalJobPayload,
  CategoryRemovalRow,
  CategoryRemovalRunOutcome,
  CategoryRemovals,
  MarketplaceCategoryRemovalEngine,
} from "./category-removal-port";
import { removalCallsOf, removalHost, type RemovalHost } from "./category-removal-store";
import { CategorySyncRetryError, unanswered } from "./category-sync";
import type { CategoryUpdateResult } from "./category-sync-port";
import { unclaimed } from "./catalogue-category";
import { catalogueConnection, isLive, truncateReason, type CatalogueRow } from "./catalogue-store";
import { liveConnections } from "./opening-hours";
import type { OutboundAttempt } from "./outbound";
import type { EngineContext } from "./ports";
import { SWEPT_JOBS } from "./retry-wait";

/**
 * A category that left the store's menu leaves the marketplace, and no product
 * is lost on the way (FUT-7685). One run is one pass over the record, and
 * each pass reads the marketplace's own item list first:
 *
 * 1. a product of the store still on sale there is published again: the host
 *    says which category it is in now, and the ordinary publish moves it;
 * 2. once nothing on sale is left, the category is hidden;
 * 3. on a LATER pass, past the time a publish already on its way needs to
 *    land, and only on a list read, understood and empty, it is deleted.
 *
 * Any doubt stops it before a call that takes something away. The delete is
 * the one step nothing undoes, so its condition is read again every time.
 *
 * As the category sync's asks: every write holds to the ask the run serves,
 * under the run's own claim. A step the marketplace answered to is written
 * under the claim alone, whatever was asked since: the next run must know.
 */

interface Run {
  ctx: EngineContext;
  host: RemovalHost;
  payload: CategoryRemovalJobPayload;
  /** The claim this run holds; null before it has one. */
  claimedAt: Date | null;
}

/** A run with its hold, the record as read under it, and what it calls with. */
interface Held extends Run {
  row: CategoryRemovalRow;
  calls: Required<CategoryRemovals>;
  connection: Exclude<Awaited<ReturnType<typeof catalogueConnection>>, { problem: unknown }>;
}

/** Thrown to end the pass from inside a step, with how it ends. */
class PassEnds extends Error {
  constructor(readonly end: () => Promise<CategoryRemovalRunOutcome>) {
    super("the pass ends here");
  }
}

/** How long a pass gives the products it sent on their way before the next one looks. */
const MOVING_MS = 60_000;

const askOf = ({ payload }: Run) => ({
  id: payload.removalId,
  clientId: payload.clientId,
  action: payload.action,
  requestedAt: new Date(payload.requestedAt),
  state: "SENDING",
});

const nowOf = ({ ctx }: Run): Date => ctx.ports.clock.now();

/** Take the record for this run, or renew the hold before a call; `data` lands with it or not at all. */
async function hold(run: Run, data: Partial<CategoryRemovalRow> = {}): Promise<void> {
  const now = nowOf(run);
  const free = run.claimedAt === null ? unclaimed(now) : { claimedAt: run.claimedAt };
  const { count } = await run.host.removals.updateMany({ where: { ...askOf(run), ...free }, data: { claimedAt: now, ...data } });
  if (count === 0) throw new PassEnds(() => notHeld(run));
  run.claimedAt = now;
}

async function notHeld(run: Run): Promise<CategoryRemovalRunOutcome> {
  if (!(await run.host.removals.findFirst({ where: askOf(run) }))) return { kind: "skipped", reason: "the ask was answered, or a newer one replaced it" };
  throw new CategorySyncRetryError("another run is working on this category's removal");
}

/** Write what the marketplace did, under the run's claim and whichever ask the record has by now. */
async function note(run: Held, data: Partial<CategoryRemovalRow>): Promise<void> {
  await run.host.removals.updateMany({ where: { id: run.row.id, claimedAt: run.claimedAt }, data });
  Object.assign(run.row, data);
}

async function settle(run: Run, data: Partial<CategoryRemovalRow>): Promise<void> {
  const { count } = await run.host.removals.updateMany({ where: { ...askOf(run), claimedAt: run.claimedAt }, data });
  if (count > 0) run.ctx.ports.publishChanged(run.payload.clientId);
}

function fails(run: Run, code: CategoryRemovalFailureCode, detail: string | null = null): PassEnds {
  return new PassEnds(async () => {
    await settle(run, { state: "FAILED", failureCode: code, failureDetail: detail === null ? null : truncateReason(detail), failedAt: nowOf(run) });
    return { kind: "failed", code };
  });
}

/** Leave the rest to a later pass: its own job while the record is young, the outbound sweep's after that. */
async function later(run: Held, reason: string, delayMs: number): Promise<CategoryRemovalRunOutcome> {
  const now = nowOf(run).getTime();
  const { requestedAt } = askOf(run);
  if (now - requestedAt.getTime() + delayMs < SWEPT_JOBS.categories.sweepAgeMs) {
    await queueRemoval(run.ctx, { ...run.row, requestedAt, action: run.payload.action }, { key: `pass:${now}`, delayMs });
  }
  return { kind: "waiting", reason };
}

/** What the run calls with, on a connection the store has on. */
async function reachOf(run: Run): Promise<Pick<Held, "calls" | "connection">> {
  const { ctx, payload } = run;
  const calls = removalCallsOf(ctx, payload.provider);
  const live = await liveConnections(ctx, payload.clientId, payload.provider);
  if (!calls || live.length === 0) throw fails(run, "NOT_CONNECTED");
  const connection = await catalogueConnection(ctx, payload.clientId, payload.provider);
  if ("problem" in connection) throw fails(run, connection.problem);
  return { calls, connection };
}

/** The items of a marketplace category. Only an answer that was understood is a list: a doubt is never an empty one. */
async function itemsIn(run: Held, externalId: string): Promise<{ items: CategoryItem[]; gone: boolean }> {
  const result = await run.calls.categoryItems({ ...run.connection, now: nowOf(run) }, externalId);
  if (result.kind === "retry") throw new CategorySyncRetryError(result.reason, result.retryAfterMs);
  if (result.kind === "refused") throw fails(run, "ITEMS_UNREADABLE", result.message);
  return result.kind === "gone" ? { items: [], gone: true } : { items: result.items, gone: false };
}

/** Whether the category is still there after the call. A refusal ends the pass, once `undo` is on record. */
async function stillThere(run: Held, result: CategoryUpdateResult, undo: Partial<CategoryRemovalRow> = {}): Promise<boolean> {
  if (result.kind === "retry") throw new CategorySyncRetryError(result.reason, result.retryAfterMs);
  if (result.kind === "refused") {
    await note(run, undo);
    throw fails(run, "REFUSED", result.message);
  }
  return result.kind === "accepted";
}

/** The category is off the marketplace: its id is worth nothing, and a restore creates it again. */
async function forget(run: Held): Promise<void> {
  const { clientId, provider, hostCategoryId, externalId } = run.row;
  // First: a record that says removed lets publishes through, and none may find the dead id.
  await run.host.rows.updateMany({ where: { clientId, provider, hostCategoryId, externalId }, data: { externalId: null, claimedAt: null } });
  await note(run, { removedAt: nowOf(run) });
}

async function removed(run: Held): Promise<CategoryRemovalRunOutcome> {
  await forget(run);
  // One whose publish landed there after the list was read is off sale now: it is sent to its category of today.
  const landed = (await publicationsOf(run.ctx, run.payload)).filter((entry) => entry.status === "PUBLISHED" && isLive(entry) && entry.sentItem?.categoryId === run.row.externalId);
  for (const entry of landed) await publishAgain(run.ctx, entry);
  await settle(run, { state: "DONE" });
  return { kind: "done", ended: "REMOVED" };
}

/** Show the category again when a hide went out, answered or not. False when the marketplace no longer has it. */
async function show(run: Held): Promise<boolean> {
  const { row, calls, connection } = run;
  if (row.hideSentAt === null) return true;
  await hold(run);
  const there = await stillThere(run, await calls.setCategoryAvailable({ ...connection, now: nowOf(run) }, row.externalId, true));
  await (there ? note(run, { hideSentAt: null, hiddenAt: null }) : forget(run));
  return there;
}

/** Leave the category as it was, with why. */
async function keep(run: Held, keptCode: CategoryKeptCode): Promise<CategoryRemovalRunOutcome> {
  if (!(await show(run))) return removed(run);
  await settle(run, { state: "DONE", keptCode });
  return { kind: "done", ended: keptCode };
}

async function hide(run: Held): Promise<CategoryRemovalRunOutcome> {
  const { row, calls, connection } = run;
  const before = { hideSentAt: row.hideSentAt };
  // On record before the call: an answer that never comes must not leave a hidden category nobody shows again.
  await hold(run, { hideSentAt: nowOf(run) });
  if (!(await stillThere(run, await calls.setCategoryAvailable({ ...connection, now: nowOf(run) }, row.externalId, false), before))) return removed(run);
  await note(run, { hiddenAt: nowOf(run) });
  return later(run, "hidden; deleted on a later pass, if it is empty then", LANDING_MS);
}

/** Send the store's products on sale there to their category of now; the pass ends unless none is left to move. */
async function moveOut(run: Held, items: readonly CategoryItem[], stored: Awaited<ReturnType<typeof storedCategories>>): Promise<void> {
  const { ctx, row, payload } = run;
  const due = await dueOn(ctx, { items, stored, leaving: row, provider: payload.provider, clientId: payload.clientId });
  await hold(run);
  for (const { row: publication } of due.filter((entry) => entry.due === "move")) await publishAgain(ctx, publication);
  const stuck = due.find((entry) => entry.due === "stuck");
  if (stuck) {
    // It stays there, so it must be seen there: it may have been put on sale after the hide.
    if (!(await show(run))) throw new PassEnds(() => removed(run));
    throw fails(run, "ITEMS_NOT_MOVED", stuck.row.failureReason);
  }
  if (due.some((entry) => entry.due !== "leave")) throw new PassEnds(() => later(run, "products are on their way out of the category", MOVING_MS));
}

async function remove(run: Held): Promise<CategoryRemovalRunOutcome> {
  const { ctx, host, row, payload } = run;
  if ((await host.port.list(payload.clientId)).some(({ id }) => id === row.hostCategoryId)) {
    await askAgain(ctx, host, row, "RESTORE");
    return { kind: "skipped", reason: "the category is in the store's menu again" };
  }
  const { items, gone } = await itemsIn(run, row.externalId);
  const stored = await storedCategories(host.rows, payload);
  await moveOut(run, items, stored);
  if (stored.some((other) => other.externalId === row.externalId && other.hostCategoryId !== row.hostCategoryId)) return keep(run, "SHARED");
  if (gone) return removed(run);
  if (items.some(({ available }) => available)) return keep(run, "ITEMS_ON_SALE");
  if (row.hiddenAt === null) return hide(run);
  if (nowOf(run).getTime() - row.hiddenAt.getTime() < LANDING_MS) return later(run, "hidden a moment ago", LANDING_MS);
  if (items.length > 0) {
    await settle(run, { state: "DONE", keptCode: "ITEMS_LEFT" });
    return { kind: "done", ended: "ITEMS_LEFT" };
  }
  await hold(run);
  await stillThere(run, await run.calls.deleteCategory({ ...run.connection, now: nowOf(run) }, row.externalId));
  return removed(run);
}

/** The items of these publications that are paused on the marketplace: publishing one would put it on sale. */
async function pausedOf(run: Held, publications: readonly CatalogueRow[]): Promise<Set<string>> {
  const paused = new Set<string>();
  const categories = new Set(publications.flatMap(({ sentItem }) => sentItem?.categoryId ?? []));
  for (const category of categories) {
    const { items } = await itemsIn(run, category);
    items.filter(({ available }) => !available).forEach(({ id }) => paused.add(id));
  }
  return paused;
}

/** Bring the category's products back to it: the ones on sale that were last sent into another. */
async function bringBack(run: Held): Promise<void> {
  const { ctx, host, row, payload } = run;
  const stored = await storedCategories(host.rows, payload);
  const current = stored.find(({ hostCategoryId }) => hostCategoryId === row.hostCategoryId)?.externalId ?? null;
  const isAway = ({ sentItem }: CatalogueRow) => sentItem?.categoryId !== undefined && sentItem.categoryId !== current;
  const sending = (await publicationsOf(ctx, payload)).filter(
    (entry) => (entry.status === "PUBLISHED" && isLive(entry) && isAway(entry)) || (entry.status === "PUBLISHING" && entry.requestedAt < row.requestedAt),
  );
  const hostItems = await hostItemsOf(ctx, payload.clientId, sending);
  const own = sending.filter(({ productId }) => hostItems.get(productId)?.hostCategoryId === row.hostCategoryId);
  const away = own.filter(({ status }) => status === "PUBLISHED");
  const paused = await pausedOf(run, away);
  await hold(run);
  for (const entry of away) if (!paused.has(entry.externalId ?? "")) await publishAgain(ctx, entry);
  // It may have read the product before the restore, and land it where it was then.
  if (own.length > away.length) throw new PassEnds(() => later(run, "a product is on its way since before the restore", MOVING_MS));
}

async function restore(run: Held): Promise<CategoryRemovalRunOutcome> {
  if (!run.row.removedAt) await show(run);
  await bringBack(run);
  await settle(run, { state: "DONE" });
  return { kind: "done", ended: "RESTORED" };
}

/** One pass under the hold; the claim is given up however it ends. */
async function pass(run: Run): Promise<CategoryRemovalRunOutcome> {
  try {
    await hold(run);
    const row = (await run.host.removals.findFirst({ where: { id: run.payload.removalId } })) as CategoryRemovalRow;
    const held: Held = Object.assign(run, { row, ...(await reachOf(run)) });
    return await (run.payload.action === "REMOVE" ? remove(held) : restore(held));
  } catch (error) {
    if (error instanceof PassEnds) return await error.end();
    throw error;
  } finally {
    if (run.claimedAt) await run.host.removals.updateMany({ where: { id: run.payload.removalId, claimedAt: run.claimedAt }, data: { claimedAt: null } });
  }
}

async function runCategoryRemoval(ctx: EngineContext, payload: CategoryRemovalJobPayload, attempt: OutboundAttempt): Promise<CategoryRemovalRunOutcome> {
  const host = removalHost(ctx, await ctx.ports.db());
  if (!host) return { kind: "skipped", reason: "the host has no categories port or model" };
  const run: Run = { ctx, host, payload, claimedAt: null };
  try {
    return await pass(run);
  } catch (error) {
    return unanswered(run, attempt, error);
  }
}

/** Bind the removal half to the engine's context. */
export function categoryRemovalEngine(ctx: EngineContext): MarketplaceCategoryRemovalEngine {
  return {
    removeCategory: (input) => removeCategory(ctx, input),
    restoreCategory: (input) => restoreCategory(ctx, input),
    categoryRemovals: (clientId) => categoryRemovals(ctx, clientId),
    runCategoryRemoval: (payload, attempt) => runCategoryRemoval(ctx, payload, attempt),
  };
}
