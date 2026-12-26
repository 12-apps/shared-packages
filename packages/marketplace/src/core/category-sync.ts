import { orderCategories } from "./category-order";
import { renamesOwed, storedCategories, type FreedName, type Rename, type StoredCategory } from "./category-behind";
import { categoryOrderOf, categorySyncHost, categoryUpdateOf, renamesInPlace, type CategorySyncHost } from "./category-updates";
import { claimIsLive, unclaimed } from "./catalogue-category";
import { catalogueConnection, truncateReason } from "./catalogue-store";
import { liveConnections } from "./opening-hours";
import type { OutboundAttempt } from "./outbound";
import type { EngineContext } from "./ports";
import { SWEPT_JOBS, waitThatFits } from "./retry-wait";
import type { MarketplaceProvider } from "./types";

/**
 * The store's category names and their order (FUT-7686, `./category-order.ts`)
 * on each marketplace (FUT-7684): the host renames a category and asks; the engine records the ask and queues one job per
 * marketplace that can change a category; the job reads the host's list AT
 * SEND TIME and renames, in place and by the stored id, every category whose
 * marketplace name is behind. It never creates one.
 *
 * `marketplace_catalogue_categories.name` is the name the MARKETPLACE has: it
 * moves only once the marketplace accepted the new one, so a rename that did
 * not land is still seen by the next run. While an answer is awaited the row
 * says so (`rename_sent_at`): its name is then nobody's word.
 *
 * One ask row per (store, marketplace): `state` SENDING → SENT | FAILED.
 * `requestedAt` is the last ask; every write of a run is predicated on it, so
 * a newer ask is never overwritten by an older answer.
 */

export type CategorySyncState = "SENDING" | "SENT" | "FAILED";

/**
 * Why an ask is FAILED. Machine codes, never a sentence: the host renders
 * them, and the marketplace's own words travel in `failureDetail`.
 * - `NOT_CONNECTED`: no live connection with a merchant id by the time the job ran.
 * - `CREDENTIALS`: none on file, or they do not open.
 * - `REFUSED`: the marketplace said no (a final 4xx).
 * - `UNANSWERED`: a day passed without an answer.
 */
export type CategorySyncFailureCode = "NOT_CONNECTED" | "CREDENTIALS" | "REFUSED" | "UNANSWERED";

export interface CategorySyncRow {
  id: string;
  clientId: string;
  provider: MarketplaceProvider;
  state: CategorySyncState;
  failureCode: CategorySyncFailureCode | null;
  failureDetail: string | null;
  requestedAt: Date;
  claimedAt: Date | null;
  sentAt: Date | null;
  failedAt: Date | null;
}

/** Where one marketplace's category names stand, for the screen. */
export type CategorySyncView = Omit<CategorySyncRow, "id" | "clientId" | "claimedAt">;

/** The job's wire name. */
export const MARKETPLACE_CATEGORIES_JOB = "marketplace.categories";

/** The job's payload: the store, the marketplace, and the ask it serves (ISO). */
export interface CategorySyncJobPayload {
  clientId: string;
  provider: MarketplaceProvider;
  requestedAt: string;
}

/** What `syncCategories` did on one marketplace. */
export type CategorySyncAskOutcome = "queued" | "unsupported" | "not-connected" | "not-queued";

export interface SyncCategoriesResult {
  marketplaces: { provider: MarketplaceProvider; outcome: CategorySyncAskOutcome }[];
}

/** What one run did. */
export type CategorySyncRunOutcome =
  | { kind: "skipped"; reason: string }
  /** `renamed`: how many categories the marketplace took a new name for; `moved`, a new position, where it is ordered. */
  | { kind: "done"; renamed: number; moved?: number }
  /** The last attempt had no answer: the ask stays SENDING, and the outbound sweep queues it again. */
  | { kind: "owed"; reason: string }
  | { kind: "failed"; code: CategorySyncFailureCode };

/** Thrown so the queue retries. Its message is what the job log reads. */
export class CategorySyncRetryError extends Error {
  constructor(message: string, readonly retryAfterMs?: number) {
    super(message);
    this.name = "CategorySyncRetryError";
  }
}

/** The engine's category half (`MarketplaceEngine` extends it). */
export interface MarketplaceCategorySyncEngine {
  /**
   * The store's categories changed: queue the names for every live connection
   * whose marketplace can change a category, or only `provider`'s. Never
   * throws for a marketplace; a host without the port or the model gets an
   * empty list.
   */
  syncCategories(input: { clientId: string; provider?: string }): Promise<SyncCategoriesResult>;
  /** Where the names stand on each marketplace, as recorded: no call goes out. */
  categorySyncState(clientId: string): Promise<CategorySyncView[]>;
  /** Bring one marketplace's names to the host's (the `marketplace.categories` job's body). */
  runCategorySync(payload: CategorySyncJobPayload, attempt: OutboundAttempt): Promise<CategorySyncRunOutcome>;
}

const NO_FAILURE = { failureCode: null, failureDetail: null, failedAt: null } as const;

export const categorySyncDedupeKey = (ask: { clientId: string; provider: string; requestedAt: Date }): string =>
  `${MARKETPLACE_CATEGORIES_JOB}:${ask.clientId}:${ask.provider}:${ask.requestedAt.getTime()}`;

async function syncCategories(ctx: EngineContext, input: { clientId: string; provider?: string }): Promise<SyncCategoriesResult> {
  const host = categorySyncHost(ctx, await ctx.ports.db());
  if (!host) return { marketplaces: [] };
  const requestedAt = ctx.ports.clock.now();
  const marketplaces: SyncCategoriesResult["marketplaces"] = [];
  for (const { provider, credentials, externalMerchantId } of await liveConnections(ctx, input.clientId, input.provider)) {
    if (!categoryUpdateOf(ctx, provider)) {
      marketplaces.push({ provider, outcome: "unsupported" });
      continue;
    }
    if (credentials === "" || !externalMerchantId) {
      marketplaces.push({ provider, outcome: "not-connected" });
      continue;
    }
    const key = { clientId: input.clientId, provider };
    const asked = { state: "SENDING", requestedAt, ...NO_FAILURE };
    await host.asks.upsert({ where: { clientId_provider: key }, create: { ...key, ...asked }, update: asked });
    const payload: CategorySyncJobPayload = { ...key, requestedAt: requestedAt.toISOString() };
    const queued = await ctx.ports.enqueue.enqueue(MARKETPLACE_CATEGORIES_JOB, payload, { dedupeKey: categorySyncDedupeKey({ ...key, requestedAt }) });
    // The ask is recorded all the same: the outbound sweep queues it again.
    if (!queued.enqueued) ctx.ports.logger.warn(`${MARKETPLACE_CATEGORIES_JOB}: ${provider} of ${input.clientId} was not queued (${queued.reason ?? "no reason"})`);
    marketplaces.push({ provider, outcome: queued.enqueued ? "queued" : "not-queued" });
  }
  if (marketplaces.some(({ outcome }) => outcome === "queued" || outcome === "not-queued")) ctx.ports.publishChanged(input.clientId);
  return { marketplaces };
}

/**
 * Ask for the names when a category's name on the marketplace is not the one
 * the host has NOW: `hostCategoryId`'s, which a publish just met, or any (a
 * connection that came on). Read after the caller's own write, so whichever of
 * the write and the store's rename came last sees the other. An ask no run
 * holds yet covers it: its run reads both later than this. Never throws: what
 * it follows (a publish, a connection saved) has already happened.
 */
export async function askIfBehind(ctx: EngineContext, connection: { clientId: string; provider: MarketplaceProvider }, hostCategoryId?: string): Promise<void> {
  const { clientId, provider } = connection;
  try {
    const db = await ctx.ports.db();
    const host = renamesInPlace(ctx, db, provider) ? categorySyncHost(ctx, db) : null;
    if (!host) return;
    const stored = await storedCategories(host.rows, connection);
    const there = stored.filter((row) => row.externalId !== null && (hostCategoryId === undefined || row.hostCategoryId === hostCategoryId));
    // Where there is an order, a category a publish just found or made may be out of its place.
    const owed = async () => categoryOrderOf(ctx, host.port, provider) !== null || renamesOwed(await host.port.list(clientId), there).length > 0;
    if (there.length === 0 || !(await owed())) return;
    if (await host.asks.findFirst({ where: { clientId, provider, state: "SENDING", claimedAt: null } })) return;
    await syncCategories(ctx, { clientId, provider });
  } catch (error) {
    ctx.ports.logger.error(`${MARKETPLACE_CATEGORIES_JOB}: ${provider} of ${clientId}: whether its names are behind could not be read`, error);
  }
}

/** One run's hold on its ask: what it writes goes through here. */
interface Run {
  ctx: EngineContext;
  host: CategorySyncHost;
  payload: CategorySyncJobPayload;
  /** The claim this run holds: the `claimedAt` it last wrote; null before it has one. */
  claimedAt: Date | null;
}

/** The ask's row while it is still owed and still the one the run serves. */
const askOf = ({ payload }: Run) => ({
  clientId: payload.clientId,
  provider: payload.provider,
  requestedAt: new Date(payload.requestedAt),
  state: "SENDING",
});

/**
 * Take the connection for this run, or renew the hold before the next
 * category. One run at a time: two at once would send two names of one
 * category and leave whichever landed last. False when the ask is no longer
 * this run's, or another live run holds the connection. `data` lands with
 * the hold or not at all.
 */
async function hold(run: Run, data: { freedNames?: readonly FreedName[] } = {}): Promise<boolean> {
  const now = run.ctx.ports.clock.now();
  const free = run.claimedAt === null ? unclaimed(now) : { claimedAt: run.claimedAt };
  const { count } = await run.host.asks.updateMany({ where: { ...askOf(run), ...free }, data: { claimedAt: now, ...data } });
  if (count > 0) run.claimedAt = now;
  return count > 0;
}

/**
 * The hold for one rename, and in the same write the name it is about to take
 * off the category: before the call, so whatever becomes of the answer the
 * name is on record. Only ever added to. What was read is still the whole list
 * when it is written back, as only the run that holds the ask writes it.
 */
async function holdToRename(run: Run, { row: { name, externalId }, shared }: Rename): Promise<boolean> {
  if (externalId === null || shared) return hold(run);
  const row = (await run.host.asks.findFirst({ where: askOf(run), select: { freedNames: true } })) as { freedNames: FreedName[] } | null;
  const freed = row?.freedNames ?? [];
  const known = freed.some((entry) => entry.name === name && entry.externalId === externalId);
  return hold(run, known ? {} : { freedNames: [...freed, { name, externalId }] });
}

/** Give up the run's own claim, whichever ask the row holds by now; one taken over meanwhile stays its new holder's. */
async function letGo({ host, payload, claimedAt }: Run): Promise<void> {
  if (claimedAt === null) return;
  await host.asks.updateMany({ where: { clientId: payload.clientId, provider: payload.provider, claimedAt }, data: { claimedAt: null } });
}

/** Write the run's outcome, only while the row still holds the ask it serves, under its own claim. */
async function settle(run: Run, data: Record<string, unknown>): Promise<void> {
  const { count } = await run.host.asks.updateMany({ where: { ...askOf(run), claimedAt: run.claimedAt }, data });
  if (count > 0) run.ctx.ports.publishChanged(run.payload.clientId);
}

async function settleFailed(run: Run, code: CategorySyncFailureCode, detail: string | null): Promise<CategorySyncRunOutcome> {
  await settle(run, { state: "FAILED", failureCode: code, failureDetail: detail === null ? null : truncateReason(detail), failedAt: run.ctx.ports.clock.now() });
  return { kind: "failed", code };
}

/** Why the run could not hold its ask: it owes nothing (a newer ask, or one answered), or another run has it, and the queue retries. */
async function notHeld(run: Run): Promise<CategorySyncRunOutcome> {
  const row = (await run.host.asks.findFirst({
    where: { clientId: run.payload.clientId, provider: run.payload.provider },
  })) as CategorySyncRow | null;
  if (!row || row.requestedAt.getTime() !== Date.parse(run.payload.requestedAt)) return { kind: "skipped", reason: "a newer ask replaced this one" };
  if (row.state !== "SENDING") return { kind: "skipped", reason: `already ${row.state}` };
  throw new CategorySyncRetryError("another run is renaming this store's categories");
}

/** What one category's rename came to; a marketplace that did not answer is a throw. */
type RenameOutcome = { kind: "renamed" | "gone" | "unsent" } | { kind: "refused"; message: string };

type Connection = Exclude<Awaited<ReturnType<typeof catalogueConnection>>, { problem: unknown }>;
type Update = NonNullable<ReturnType<typeof categoryUpdateOf>>;

/** What a run renames with. */
interface Reach {
  update: Update;
  connection: Connection;
}

/** What is known of a category's name on the marketplace, written only while the row is still the one that was read. */
async function writeName({ host }: Run, read: StoredCategory, { name, renameSentAt }: Pick<StoredCategory, "name" | "renameSentAt">): Promise<boolean> {
  const where = { id: read.id, externalId: read.externalId, name: read.name, renameSentAt: read.renameSentAt };
  return (await host.rows.updateMany({ where, data: { name, renameSentAt } })).count > 0;
}

/** Rename one category on the marketplace, then on its row: only while the row is still the one that was read. */
async function renameOne(run: Run, { update, connection }: Reach, { row, name, shared }: Rename): Promise<RenameOutcome> {
  const now = run.ctx.ports.clock.now();
  if (row.externalId === null) {
    // Its next publish creates it under the host's name, unless one is creating it now, under the old one.
    if (claimIsLive(row.claimedAt, now)) throw new CategorySyncRetryError(`a publish is creating the category "${row.name}"`);
    return { kind: "unsent" };
  }
  if (shared) {
    // Not its own to rename: it lets go of the id, and its next publish finds or creates one of its own.
    await connection.forgetCategory(row.name, row.hostCategoryId, row.externalId);
    return { kind: "unsent" };
  }
  // Before the call: an answer that never comes must not leave the old name standing as the marketplace's.
  const sent = { ...row, renameSentAt: now };
  if (!(await writeName(run, row, sent))) throw new CategorySyncRetryError(`the category "${row.name}" changed meanwhile`);
  const result = await update({ ...connection, now }, row.externalId, { name });
  if (result.kind === "retry") throw new CategorySyncRetryError(`${row.name}: ${result.reason}`, result.retryAfterMs);
  if (result.kind === "refused") {
    // It kept the name it had: what was known of it before this call still is.
    await writeName(run, sent, row);
    return { kind: "refused", message: result.message };
  }
  if (result.kind === "gone") {
    // Its next publish finds or creates it, under the name the host has by then.
    await connection.forgetCategory(row.name, row.hostCategoryId, row.externalId);
    return { kind: "gone" };
  }
  await writeName(run, sent, { name, renameSentAt: null });
  return { kind: "renamed" };
}

/**
 * Rename what is behind, one category at a time; a refused one does not hold
 * back the others. The host's list is read once the run holds the connection,
 * and the hold is renewed before each category, so an ask that came meanwhile
 * ends this run instead of racing it: null then.
 */
async function renameBehind(run: Run, reach: Reach): Promise<{ renamed: number; refusal: string | null } | null> {
  let renamed = 0;
  let refusal: string | null = null;
  const categories = await run.host.port.list(run.payload.clientId);
  const stored = await storedCategories(run.host.rows, run.payload);
  for (const rename of renamesOwed(categories, stored)) {
    if (!(await holdToRename(run, rename))) return null;
    const outcome = await renameOne(run, reach, rename);
    if (outcome.kind === "renamed") renamed += 1;
    if (outcome.kind === "refused") refusal ??= outcome.message;
  }
  return { renamed, refusal };
}

/** The menu's order, after the renames and under the same hold; `moved` only where both sides state one, and null when the hold was lost. */
async function orderAfter(run: Run, connection: Connection): Promise<{ refusal: string | null; tally: { moved?: number } } | null> {
  const order = categoryOrderOf(run.ctx, run.host.port, run.payload.provider);
  if (!order) return { refusal: null, tally: {} };
  const { host, payload } = run;
  const ordered = await orderCategories(run.ctx, { order, rows: host.rows, payload, connection, hold: () => hold(run) });
  if (ordered.kind === "retry") throw new CategorySyncRetryError(ordered.reason, ordered.retryAfterMs);
  return ordered.kind === "unheld" ? null : { refusal: ordered.refusal, tally: { moved: ordered.moved } };
}

/** What the run owes: the names, then the order. */
async function renameAll(run: Run): Promise<CategorySyncRunOutcome> {
  const { ctx, payload } = run;
  const update = categoryUpdateOf(ctx, payload.provider);
  const connection = await catalogueConnection(ctx, payload.clientId, payload.provider);
  if (!update) return settleFailed(run, "NOT_CONNECTED", null);
  if ("problem" in connection) return settleFailed(run, connection.problem, null);
  const named = await renameBehind(run, { update, connection });
  if (!named) return notHeld(run);
  const ordered = await orderAfter(run, connection);
  if (!ordered) return notHeld(run);
  const refusal = named.refusal ?? ordered.refusal;
  if (refusal !== null) return settleFailed(run, "REFUSED", refusal);
  await settle(run, { state: "SENT", sentAt: ctx.ports.clock.now(), ...NO_FAILURE });
  return { kind: "done", renamed: named.renamed, ...ordered.tally };
}

/** No answer (or a throw: the host's list, a write): the queue retries, and after the last attempt the ask is the sweep's. */
export function unanswered(
  { ctx, payload }: Pick<Run, "ctx" | "payload">,
  attempt: OutboundAttempt,
  error: unknown,
): Extract<CategorySyncRunOutcome, { kind: "owed" }> {
  const reason = error instanceof Error ? error.message : String(error);
  if (attempt.attempt >= attempt.maxAttempts) {
    ctx.ports.logger.error(`${MARKETPLACE_CATEGORIES_JOB}: ${payload.provider} of ${payload.clientId} left to the sweep: ${reason}`);
    return { kind: "owed", reason };
  }
  const asked = error instanceof CategorySyncRetryError ? error.retryAfterMs : undefined;
  const room = { job: SWEPT_JOBS.categories, askedAt: new Date(payload.requestedAt) };
  throw new CategorySyncRetryError(reason, waitThatFits(ctx, asked, room, attempt));
}

async function runCategorySync(ctx: EngineContext, payload: CategorySyncJobPayload, attempt: OutboundAttempt): Promise<CategorySyncRunOutcome> {
  const host = categorySyncHost(ctx, await ctx.ports.db());
  if (!host) return { kind: "skipped", reason: "the host has no categories port or model" };
  const run: Run = { ctx, host, payload, claimedAt: null };
  try {
    if (!(await hold(run))) return await notHeld(run);
    try {
      return await renameAll(run);
    } finally {
      await letGo(run);
    }
  } catch (error) {
    return unanswered(run, attempt, error);
  }
}

async function categorySyncState(ctx: EngineContext, clientId: string): Promise<CategorySyncView[]> {
  const asks = (await ctx.ports.db()).marketplaceCatalogueCategorySync;
  if (!asks) return [];
  const rows = (await asks.findMany({ where: { clientId }, orderBy: { provider: "asc" } })) as CategorySyncRow[];
  return rows.map(({ provider, state, failureCode, failureDetail, requestedAt, sentAt, failedAt }) => ({
    provider,
    state,
    failureCode,
    failureDetail,
    requestedAt,
    sentAt,
    failedAt,
  }));
}

/** Bind the category half to the engine's context. */
export function categorySyncEngine(ctx: EngineContext): MarketplaceCategorySyncEngine {
  return {
    syncCategories: (input) => syncCategories(ctx, input),
    categorySyncState: (clientId) => categorySyncState(ctx, clientId),
    runCategorySync: (payload, attempt) => runCategorySync(ctx, payload, attempt),
  };
}
