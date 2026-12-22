import type { HostCategory } from "./category-sync-port";
import { categorySyncHost, categoryUpdateOf, type CategorySyncHost } from "./category-updates";
import { catalogueConnection, truncateReason } from "./catalogue-store";
import { liveConnections } from "./opening-hours";
import type { OutboundAttempt } from "./outbound";
import type { EngineContext } from "./ports";
import { SWEPT_JOBS, waitThatFits } from "./retry-wait";
import type { MarketplaceProvider } from "./types";

/**
 * The store's category names on each marketplace (FUT-7684): the host renames
 * a category and asks; the engine records the ask and queues one job per
 * marketplace that can change a category; the job reads the host's list AT
 * SEND TIME and renames, in place and by the stored id, every category whose
 * marketplace name is behind. It never creates one.
 *
 * `marketplace_catalogue_categories.name` is the name the MARKETPLACE has: it
 * moves only once the marketplace accepted the new one, so a rename that did
 * not land is still seen by the next run.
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
  /** `renamed`: how many categories the marketplace took a new name for. */
  | { kind: "done"; renamed: number }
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

/** One run's hold on its ask: what it writes goes through here. */
interface Run {
  ctx: EngineContext;
  host: CategorySyncHost;
  payload: CategorySyncJobPayload;
}

/** The ask's row while it is still the one the run serves. */
const askOf = ({ payload }: Run) => ({
  clientId: payload.clientId,
  provider: payload.provider,
  requestedAt: new Date(payload.requestedAt),
});

/** Write the run's outcome, only while the row still holds the ask it serves. */
async function settle(run: Run, data: Record<string, unknown>): Promise<void> {
  const { count } = await run.host.asks.updateMany({ where: { ...askOf(run), state: "SENDING" }, data });
  if (count > 0) run.ctx.ports.publishChanged(run.payload.clientId);
}

async function settleFailed(run: Run, code: CategorySyncFailureCode, detail: string | null): Promise<CategorySyncRunOutcome> {
  await settle(run, { state: "FAILED", failureCode: code, failureDetail: detail === null ? null : truncateReason(detail), failedAt: run.ctx.ports.clock.now() });
  return { kind: "failed", code };
}

/** Why this run owes nothing, or null when it does: a newer ask, or one already answered. */
async function staleReason(run: Run): Promise<string | null> {
  const row = (await run.host.asks.findFirst({
    where: { clientId: run.payload.clientId, provider: run.payload.provider },
  })) as CategorySyncRow | null;
  if (!row || row.requestedAt.getTime() !== Date.parse(run.payload.requestedAt)) return "a newer ask replaced this one";
  return row.state === "SENDING" ? null : `already ${row.state}`;
}

/** A stored category: the host's id, the marketplace's id, and the name the marketplace has. */
interface StoredCategory {
  id: string;
  hostCategoryId: string | null;
  externalId: string;
  name: string;
}

interface Rename {
  row: StoredCategory;
  name: string;
}

/** The categories whose marketplace name is behind the host's, in the menu's order. */
function renamesOwed(categories: readonly HostCategory[], stored: readonly StoredCategory[]): Rename[] {
  const byHostId = new Map(stored.map((row) => [row.hostCategoryId, row]));
  return categories.flatMap((category) => {
    const row = byHostId.get(category.id);
    const name = category.name.trim();
    return row && name !== "" && row.name !== name ? [{ row, name }] : [];
  });
}

async function storedCategories(run: Run): Promise<StoredCategory[]> {
  const { clientId, provider } = run.payload;
  return (await run.host.rows.findMany({
    where: { clientId, provider, externalId: { not: null } },
    select: { id: true, hostCategoryId: true, externalId: true, name: true },
  })) as StoredCategory[];
}

/** What one category's rename came to; a marketplace that did not answer is a throw. */
type RenameOutcome = { kind: "renamed" | "gone" } | { kind: "refused"; message: string };

type Connection = Exclude<Awaited<ReturnType<typeof catalogueConnection>>, { problem: unknown }>;
type Update = NonNullable<ReturnType<typeof categoryUpdateOf>>;

/** Rename one category on the marketplace, then on its row: only while the row is still the one that was read. */
async function renameOne(run: Run, update: Update, connection: Connection, { row, name }: Rename): Promise<RenameOutcome> {
  const result = await update({ ...connection, now: run.ctx.ports.clock.now() }, row.externalId, { name });
  if (result.kind === "retry") throw new CategorySyncRetryError(`${row.name}: ${result.reason}`, result.retryAfterMs);
  if (result.kind === "refused") return { kind: "refused", message: result.message };
  if (result.kind === "gone") {
    // Its next publish finds or creates it, under the name the host has by then.
    await connection.forgetCategory(row.name, row.hostCategoryId, row.externalId);
    return { kind: "gone" };
  }
  await run.host.rows.updateMany({ where: { id: row.id, externalId: row.externalId, name: row.name }, data: { name } });
  return { kind: "renamed" };
}

/** Rename what is behind, one category at a time; a refused one does not hold back the others. */
async function renameAll(run: Run): Promise<CategorySyncRunOutcome> {
  const { ctx, payload } = run;
  const update = categoryUpdateOf(ctx, payload.provider);
  const connection = await catalogueConnection(ctx, payload.clientId, payload.provider);
  if (!update) return settleFailed(run, "NOT_CONNECTED", null);
  if ("problem" in connection) return settleFailed(run, connection.problem, null);
  let renamed = 0;
  let refusal: string | null = null;
  for (const rename of renamesOwed(await run.host.port.list(payload.clientId), await storedCategories(run))) {
    const outcome = await renameOne(run, update, connection, rename);
    if (outcome.kind === "renamed") renamed += 1;
    if (outcome.kind === "refused") refusal ??= outcome.message;
  }
  if (refusal !== null) return settleFailed(run, "REFUSED", refusal);
  await settle(run, { state: "SENT", sentAt: ctx.ports.clock.now(), ...NO_FAILURE });
  return { kind: "done", renamed };
}

/** No answer (or a throw: the host's list, a write): the queue retries, and after the last attempt the ask is the sweep's. */
function unanswered({ ctx, payload }: Run, attempt: OutboundAttempt, error: unknown): CategorySyncRunOutcome {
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
  const run: Run = { ctx, host, payload };
  try {
    const stale = await staleReason(run);
    return stale === null ? await renameAll(run) : { kind: "skipped", reason: stale };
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
