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
 */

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

/** One move, and what follows from its answer: a category the marketplace no longer has lets go of its id. */
async function moveOne(ctx: EngineContext, { order, connection }: CategoryOrderRun, row: StoredCategory, { externalId, position }: CategoryMove) {
  const result = await order.move({ ...connection, now: ctx.ports.clock.now() }, externalId, position);
  // Its next publish finds or creates it, and asks for the order again.
  if (result.kind === "gone") await connection.forgetCategory(row.name, row.hostCategoryId, externalId);
  return result;
}

/** The store's own rows in the host's order, as they stand after the run's renames. */
async function wanted(ctx: EngineContext, { order, rows, payload }: CategoryOrderRun): Promise<Map<string, StoredCategory>> {
  const places = await order.order(payload.clientId);
  const leaving = await idsUnderRemoval(ctx, await ctx.ports.db(), payload);
  return ownRows(places, await storedCategories(rows, payload), leaving);
}

export async function orderCategories(ctx: EngineContext, run: CategoryOrderRun): Promise<CategoryOrderOutcome> {
  const own = await wanted(ctx, run);
  let moved = 0;
  let refusal: string | null = null;
  if (own.size === 0) return { kind: "ordered", moved, refusal };
  const listed = await run.order.positions({ ...run.connection, now: ctx.ports.clock.now() });
  if (listed.kind === "retry") return { kind: "retry", reason: `category order: ${listed.reason}`, retryAfterMs: listed.retryAfterMs };
  if (listed.kind === "refused") return { kind: "ordered", moved, refusal: listed.message };
  for (const move of movesOwed([...own.keys()], listed.categories)) {
    if (!(await run.hold())) return { kind: "unheld" };
    const row = own.get(move.externalId)!;
    const result = await moveOne(ctx, run, row, move);
    if (result.kind === "retry") return { kind: "retry", reason: `category order of ${row.name}: ${result.reason}`, retryAfterMs: result.retryAfterMs };
    if (result.kind === "refused") refusal ??= result.message;
    if (result.kind === "accepted") moved += 1;
  }
  return { kind: "ordered", moved, refusal };
}
