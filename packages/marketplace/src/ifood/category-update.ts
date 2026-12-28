import type { MarketplaceHttpResponse } from "../core/adapter";
import type { CategoryCallContext, CategoryPositionsResult, CategoryUpdateResult, ListedCategory } from "../core/category-sync-port";
import { categoriesPath } from "./catalogs";
import { call, failureOf, ok, parse, type Failure } from "./catalogue-call";
import { catalogOf, categoryIdsIn } from "./catalogue-category";

/**
 * Whether a category list proves that iFood no longer has the category: a full
 * answer without its id, so exactly 200 (a 206 is part of a list) and an id on
 * every row. An empty list is one: a store whose only category was deleted has
 * no other to show.
 */
function provesGone(listed: MarketplaceHttpResponse, externalId: string): boolean {
  const rows = listed.status === 200 ? parse(listed.body) : null;
  if (!Array.isArray(rows)) return false;
  const read = rows.every((row: unknown) => typeof (row as { id?: unknown } | null)?.id === "string");
  return read && !categoryIdsIn(listed.body).has(externalId);
}

/**
 * What a refused update means. iFood's refusal does not say reliably that the
 * category is unknown (`categoryWentStale`), so its list does: an id that is
 * not in it is `gone` ({@link provesGone}). A list that proves nothing (refused
 * itself, in part, or not understood) leaves the refusal as it was; one not
 * answered is a retry.
 */
export async function refusalOf(ctx: CategoryCallContext, catalogId: string, externalId: string, refused: Failure): Promise<CategoryUpdateResult> {
  const listed = await call(ctx, "GET", categoriesPath(catalogId));
  if ("kind" in listed) return listed.kind === "retry" ? listed : refused;
  if (!ok(listed)) {
    const failure = failureOf(listed);
    return failure.kind === "retry" ? failure : refused;
  }
  return provesGone(listed, externalId) ? { kind: "gone" } : refused;
}

/** One `PATCH` of one category: what is not in `change` keeps its value. */
async function patchCategory(ctx: CategoryCallContext, externalId: string, change: { name: string } | { index: number }): Promise<CategoryUpdateResult> {
  const catalog = await catalogOf(ctx);
  if ("kind" in catalog) return catalog;
  const patched = await call(ctx, "PATCH", `${categoriesPath(catalog.catalogId)}/${encodeURIComponent(externalId)}`, change);
  if ("kind" in patched) return patched;
  if (ok(patched)) return { kind: "accepted" };
  const failure = failureOf(patched);
  return failure.kind === "refused" ? refusalOf(ctx, catalog.catalogId, externalId, failure) : failure;
}

/**
 * Change ONE category in place (FUT-7684):
 * `PATCH /merchants/{id}/catalogs/{catalogId}/categories/{categoryId}`.
 *
 * MEASURED by a direct call on the test merchant, 2026-12-24: a `{ name }` alone
 * answers 200 and the category keeps its id. The engine's own rename has not run
 * end to end there yet. DOCUMENTED (iFood's API reference, Catalog v2.0): the
 * body takes `name` (up to 100), `externalCode`, `status` and `index`, and a
 * field not sent keeps its value; 409 for two categories of one name. `status`
 * is never sent: iFood may apply it to the items in the category. A refusal is
 * the answer, in iFood's own words: this never falls back to creating a category.
 */
export function updateCategory(ctx: CategoryCallContext, externalId: string, change: { name: string }): Promise<CategoryUpdateResult> {
  return patchCategory(ctx, externalId, { name: change.name });
}

/**
 * Change ONE category's place in the list (FUT-7686), by the same call with
 * `index` alone. MEASURED on the test merchant: 200, and the list's `sequence`
 * follows `index`; iFood makes NO room, so two categories can hold one index.
 */
export function moveCategory(ctx: CategoryCallContext, externalId: string, position: number): Promise<CategoryUpdateResult> {
  return patchCategory(ctx, externalId, { index: position });
}

/** The list's ids and indexes, or null: a row without an id, or an index that is no whole number, is a list not understood. */
function positionsIn(body: string): ListedCategory[] | null {
  const rows = parse(body);
  if (!Array.isArray(rows)) return null;
  const categories: ListedCategory[] = [];
  for (const row of rows as ({ id?: unknown; index?: unknown } | null)[]) {
    const id = row?.id;
    const position = row?.index ?? null;
    if (typeof id !== "string" || (position !== null && !Number.isInteger(position))) return null;
    categories.push({ id, position: position as number | null });
  }
  return categories;
}

/**
 * Every category of the catalog with its `index` (FUT-7686). Only a whole list,
 * 200 and an array, is one: a part of it would hide a category whose place is
 * not to be taken, so anything else is tried again later.
 */
export async function categoryPositions(ctx: CategoryCallContext): Promise<CategoryPositionsResult> {
  const catalog = await catalogOf(ctx);
  if ("kind" in catalog) return catalog;
  const listed = await call(ctx, "GET", categoriesPath(catalog.catalogId));
  if ("kind" in listed) return listed;
  if (!ok(listed)) return failureOf(listed);
  const categories = listed.status === 200 ? positionsIn(listed.body) : null;
  return categories ? { kind: "listed", categories } : { kind: "retry", reason: `category list not understood (HTTP ${listed.status})` };
}
