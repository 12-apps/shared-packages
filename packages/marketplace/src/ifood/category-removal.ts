import type { CategoryItemsResult, CategoryItem } from "../core/category-removal-port";
import type { CategoryCallContext, CategoryUpdateResult } from "../core/category-sync-port";
import { call, failureOf, ok, parse, type Failure } from "./catalogue-call";
import { catalogOf } from "./catalogue-category";
import { refusalOf } from "./category-update";

/**
 * A category taken off iFood (FUT-7685): its item list, and its deletion.
 *
 * DOCUMENTED (iFood's API reference, Catalog v2.0, 2026-12-24):
 * `DELETE /merchants/{merchantId}/categories/{categoryId}`, at merchant level,
 * answers 200, 400, or 404 for a category not found, and deletes every item in
 * the category too, in all the merchant's services. It names no refusal for a
 * category that still holds items, so the caller reads the list first.
 * MEASURED by direct calls on the test merchant, 2026-12-24: the item list, and
 * the DELETE of an EMPTY category (twice: 200 with an empty body, then its items
 * answer 404). Not tried on a category that holds items, and the engine's own
 * removal has not run end to end there yet.
 */

/** What a refusal means: the category list has the last word, and one that does not say leaves the refusal as it was. */
async function meaningOf(ctx: CategoryCallContext, externalId: string, refused: Failure): Promise<CategoryUpdateResult> {
  const catalog = await catalogOf(ctx);
  if ("kind" in catalog) return catalog.kind === "retry" ? catalog : refused;
  return refusalOf(ctx, catalog.catalogId, externalId, refused);
}

/** The keys of the answer as measured on the test merchant (six categories, two of them empty), sorted. */
const LIST_KEYS = "categoryId,items,optionGroups,options,products";

const isEmpty = (list: unknown): boolean => Array.isArray(list) && list.length === 0;

/**
 * The list as iFood answers it, or null when any of it is not as measured. The
 * caller deletes on an empty one, so a key never seen (a next page, a total),
 * another category's id, or products with no item is a doubt, and an item not
 * understood must not go uncounted.
 */
function itemsOf(body: string, externalId: string): CategoryItem[] | null {
  const answer = parse(body) as Record<string, unknown> | null;
  if (Object.keys(answer ?? {}).sort().join() !== LIST_KEYS || answer?.categoryId !== externalId) return null;
  const { items, products, optionGroups, options } = answer;
  if (!Array.isArray(items)) return null;
  if (items.length === 0 && ![products, optionGroups, options].every(isEmpty)) return null;
  const read = items.flatMap((item: { id?: unknown; status?: unknown } | null) =>
    typeof item?.id === "string" && (item.status === "AVAILABLE" || item.status === "UNAVAILABLE") ? [{ id: item.id, available: item.status === "AVAILABLE" }] : [],
  );
  return read.length === items.length ? read : null;
}

/**
 * `GET /merchants/{id}/categories/{categoryId}/items` (merchant-level): paused
 * items are listed as `UNAVAILABLE`. iFood answers 404 for an id it does not
 * have; the category list has the last word on that, as for every refusal.
 * Only a 200 is a list: another 2xx (a 206, a 202) may hold a part of it.
 */
export async function categoryItems(ctx: CategoryCallContext, externalId: string): Promise<CategoryItemsResult> {
  const listed = await call(ctx, "GET", `categories/${encodeURIComponent(externalId)}/items`);
  if ("kind" in listed) return listed;
  if (ok(listed)) {
    const items = listed.status === 200 ? itemsOf(listed.body, externalId) : null;
    return items ? { kind: "listed", items } : { kind: "refused", status: listed.status, message: `item list not understood: ${listed.body.slice(0, 200)}` };
  }
  const failure = failureOf(listed);
  if (failure.kind === "retry" || listed.status !== 404) return failure;
  const said = await meaningOf(ctx, externalId, failure);
  return said.kind === "accepted" ? failure : said;
}

export async function deleteCategory(ctx: CategoryCallContext, externalId: string): Promise<CategoryUpdateResult> {
  const deleted = await call(ctx, "DELETE", `categories/${encodeURIComponent(externalId)}`);
  if ("kind" in deleted) return deleted;
  if (ok(deleted)) return { kind: "accepted" };
  const failure = failureOf(deleted);
  return failure.kind === "refused" ? meaningOf(ctx, externalId, failure) : failure;
}
