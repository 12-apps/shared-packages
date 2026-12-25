import type { StoredCategory } from "./category-behind";
import { storedCategories } from "./category-behind";
import { idsUnderRemoval } from "./category-removal-store";
import type { CategoryCallContext, HostCategoryPlace, ListedCategory } from "./category-sync-port";
import type { CategoryOrder, CategoryRowsTable } from "./category-updates";
import type { EngineContext } from "./ports";
import type { MarketplaceProvider } from "./types";

/**
 * The menu's category order on a marketplace (FUT-7686), a step of the category
 * sync's run (`./category-sync.ts`). The store's own categories are dealt the
 * positions they already hold, in the host's order: one made on the
 * marketplace's portal is never written and keeps its place. Nothing is
 * remembered: the marketplace's list is read each run, and only what differs
 * from it is sent.
 *
 * A read can be behind the writes before it, this run's or an earlier one's, so
 * a pass never ends on its first read: it waits {@link CATEGORY_ORDER_SETTLE_MS}
 * and reads again, until a read owes no move and shows every category.
 */

/**
 * The wait before a read is believed. MEASURED on iFood's test merchant,
 * 2026-12-25: its category list showed a create or a move up to about 1.4 s
 * after the write's answer, and a delete at once.
 */
export const CATEGORY_ORDER_SETTLE_MS = 3_000;

/** The reads one pass takes at most, so it writes at most one time fewer. */
const MOST_READS = 4;

export interface CategoryMove {
  externalId: string;
  position: number;
}

/**
 * The moves that put `own` (ids, in the wanted order) in that order. The
 * positions are the ones `own` already holds and no other category does; where
 * those are too few (equal or missing ones), the next free numbers make up the
 * rest. An id the list does not have is left alone.
 */
export function movesOwed(own: readonly string[], listed: readonly ListedCategory[]): CategoryMove[] {
  const there = own.flatMap((id) => listed.find((category) => category.id === id) ?? []);
  const others = new Set(listed.filter(({ id }) => !own.includes(id)).flatMap(({ position }) => position ?? []));
  const slots = [...new Set(there.flatMap(({ position }) => position ?? []))].filter((position) => !others.has(position)).sort((a, b) => a - b);
  for (let next = (slots[0] ?? Math.max(0, ...others)) + 1; slots.length < there.length; next += 1) {
    if (!others.has(next) && !slots.includes(next)) slots.push(next);
  }
  slots.sort((a, b) => a - b);
  return there.flatMap(({ id, position }, index) => (position === slots[index] ? [] : [{ externalId: id, position: slots[index]! }]));
}

/** The rows of the store's categories on the marketplace, in the host's order, none leaving it. */
function ownRows(places: readonly HostCategoryPlace[], stored: readonly StoredCategory[], leaving: readonly string[]): Map<string, StoredCategory> {
  const at = (place: HostCategoryPlace) => (row: StoredCategory) =>
    typeof place === "string" ? row.hostCategoryId === place : row.hostCategoryId === null && row.name === place.uncategorised.trim();
  const listed = places.flatMap((place) => stored.filter(at(place)));
  return new Map(listed.flatMap((row) => (row.externalId === null || leaving.includes(row.externalId) ? [] : [[row.externalId, row] as const])));
}

export type CategoryOrderOutcome =
  /** `refusal`: the marketplace's words for the first call it refused; the other moves went out all the same. */
  | { kind: "ordered"; moved: number; refusal: string | null }
  | { kind: "retry"; reason: string; retryAfterMs?: number }
  /** The run no longer holds its ask. */
  | { kind: "unheld" };

export interface CategoryOrderRun {
  order: CategoryOrder;
  rows: CategoryRowsTable;
  payload: { clientId: string; provider: MarketplaceProvider };
  connection: Omit<CategoryCallContext, "now"> & {
    forgetCategory(name: string, hostCategoryId: string | null, externalId: string): Promise<unknown>;
  };
  /** Renew the run's hold before a write, so an ask that came meanwhile ends this run. */
  hold: () => Promise<boolean>;
}

/** A category the marketplace no longer has lets go of its id and of the pass; its next publish finds or creates it, and asks again. */
async function letGoOf({ connection }: CategoryOrderRun, own: Map<string, StoredCategory>, externalId: string): Promise<void> {
  const row = own.get(externalId)!;
  own.delete(externalId);
  await connection.forgetCategory(row.name, row.hostCategoryId, externalId);
}

/** The store's own rows in the host's order, as they stand after the run's renames. */
async function wanted(ctx: EngineContext, { order, rows, payload }: CategoryOrderRun): Promise<Map<string, StoredCategory>> {
  const places = await order.order(payload.clientId);
  const leaving = await idsUnderRemoval(ctx, await ctx.ports.db(), payload);
  return ownRows(places, await storedCategories(rows, payload), leaving);
}

type Stopped = Exclude<CategoryOrderOutcome, { kind: "ordered" }>;

interface Sent {
  moved: number;
  refusal: string | null;
}

/** Send one read's moves; a refused one does not hold back the others. */
async function sendMoves(ctx: EngineContext, run: CategoryOrderRun, own: Map<string, StoredCategory>, moves: readonly CategoryMove[], sent: Sent): Promise<Stopped | null> {
  for (const { externalId, position } of moves) {
    if (!(await run.hold())) return { kind: "unheld" };
    const result = await run.order.move({ ...run.connection, now: ctx.ports.clock.now() }, externalId, position);
    if (result.kind === "retry") {
      return { kind: "retry", reason: `category order of ${own.get(externalId)!.name}: ${result.reason}`, retryAfterMs: result.retryAfterMs };
    }
    if (result.kind === "gone") await letGoOf(run, own, externalId);
    if (result.kind === "refused") sent.refusal ??= result.message;
    if (result.kind === "accepted") sent.moved += 1;
  }
  return null;
}

/** Renew the hold, then wait out what the marketplace's list is behind by. */
async function settleWait(ctx: EngineContext, run: CategoryOrderRun): Promise<boolean> {
  if (!(await run.hold())) return false;
  await (ctx.ports.clock.sleep?.(CATEGORY_ORDER_SETTLE_MS) ?? new Promise<void>((resolve) => setTimeout(resolve, CATEGORY_ORDER_SETTLE_MS)));
  return true;
}

/**
 * The last read a pass may take: a list still in another order is tried again
 * later. A category it still does not show is one the marketplace no longer has
 * (a whole list without its id, after every wait), so it is let go of.
 */
async function lastRead(run: CategoryOrderRun, own: Map<string, StoredCategory>, moves: number, unshown: readonly string[], sent: Sent): Promise<CategoryOrderOutcome> {
  if (moves > 0) return { kind: "retry", reason: "category order: iFood still shows another order" };
  if (!(await run.hold())) return { kind: "unheld" };
  for (const externalId of unshown) await letGoOf(run, own, externalId);
  return { kind: "ordered", ...sent };
}

/** What one read of the list owes: the moves, and the own categories it does not show; or how the pass ends on it. */
async function readList(ctx: EngineContext, run: CategoryOrderRun, own: Map<string, StoredCategory>, sent: Sent) {
  const listed = await run.order.positions({ ...run.connection, now: ctx.ports.clock.now() });
  if (listed.kind === "retry") return { kind: "retry" as const, reason: `category order: ${listed.reason}`, retryAfterMs: listed.retryAfterMs };
  if (listed.kind === "refused") return { kind: "ordered" as const, moved: sent.moved, refusal: listed.message };
  const unshown = [...own.keys()].filter((id) => listed.categories.every((category) => category.id !== id));
  return { kind: "read" as const, moves: movesOwed([...own.keys()], listed.categories), unshown };
}

export async function orderCategories(ctx: EngineContext, run: CategoryOrderRun): Promise<CategoryOrderOutcome> {
  const own = await wanted(ctx, run);
  const sent: Sent = { moved: 0, refusal: null };
  if (own.size === 0) return { kind: "ordered", ...sent };
  for (let reads = 1; ; reads += 1) {
    const list = await readList(ctx, run, own, sent);
    if (list.kind !== "read") return list;
    const { moves, unshown } = list;
    if (reads > 1 && moves.length + unshown.length === 0) return { kind: "ordered", ...sent };
    if (reads === MOST_READS) return lastRead(run, own, moves.length, unshown, sent);
    const stopped = await sendMoves(ctx, run, own, moves, sent);
    if (stopped) return stopped;
    // A refused move would be owed again on every read: the run ends on its words.
    if (sent.refusal !== null) return { kind: "ordered", ...sent };
    if (!(await settleWait(ctx, run))) return { kind: "unheld" };
  }
}
