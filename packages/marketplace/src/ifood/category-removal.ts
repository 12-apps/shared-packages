import type { CategoryItemsResult, CategoryItem } from "../core/category-removal-port";
import type { CategoryCallContext, CategoryUpdateResult } from "../core/category-sync-port";
import { categoriesPath } from "./catalogs";
import { call, failureOf, ok, parse } from "./catalogue-call";
import { catalogOf } from "./catalogue-category";
import { patchCategory, refusalOf } from "./category-update";

/**
 * A category taken off iFood (FUT-7685): its item list, hidden, deleted.
 *
 * NEVER SENT to iFood by the time this shipped, in any environment: the hide
 * (`PATCH … { status }`) and the `DELETE`. iFood's pages name both methods and
 * paths; the PATCH's body is ESTIMATED from the create's fields. Only the item
 * list was measured (read, test merchant, 2026-12-24).
 */

/** The list as iFood answers it, or null when any of it is not as measured: an item not understood must not go uncounted. */
function itemsOf(body: string): CategoryItem[] | null {
  const items = (parse(body) as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return null;
  const read = items.flatMap((item: { id?: unknown; status?: unknown } | null) =>
    typeof item?.id === "string" && (item.status === "AVAILABLE" || item.status === "UNAVAILABLE") ? [{ id: item.id, available: item.status === "AVAILABLE" }] : [],
  );
  return read.length === items.length ? read : null;
}

/**
 * `GET /merchants/{id}/categories/{categoryId}/items` (merchant-level): paused
 * items are listed as `UNAVAILABLE`. iFood answers 404 for an id it does not
 * have; the category list has the last word on that, as for every refusal.
 */
export async function categoryItems(ctx: CategoryCallContext, externalId: string): Promise<CategoryItemsResult> {
  const listed = await call(ctx, "GET", `categories/${encodeURIComponent(externalId)}/items`);
  if ("kind" in listed) return listed;
  if (ok(listed)) {
    const items = itemsOf(listed.body);
    return items ? { kind: "listed", items } : { kind: "refused", status: listed.status, message: `item list not understood: ${listed.body.slice(0, 200)}` };
  }
  const failure = failureOf(listed);
  if (failure.kind === "retry" || listed.status !== 404) return failure;
  const catalog = await catalogOf(ctx);
  if ("kind" in catalog) return catalog;
  const said = await refusalOf(ctx, catalog.catalogId, externalId, failure);
  return said.kind === "accepted" ? failure : said;
}

export const setCategoryAvailable = (ctx: CategoryCallContext, externalId: string, available: boolean): Promise<CategoryUpdateResult> =>
  patchCategory(ctx, externalId, { status: available ? "AVAILABLE" : "UNAVAILABLE" });

export async function deleteCategory(ctx: CategoryCallContext, externalId: string): Promise<CategoryUpdateResult> {
  const catalog = await catalogOf(ctx);
  if ("kind" in catalog) return catalog;
  const deleted = await call(ctx, "DELETE", `${categoriesPath(catalog.catalogId)}/${encodeURIComponent(externalId)}`);
  if ("kind" in deleted) return deleted;
  if (ok(deleted)) return { kind: "accepted" };
  const failure = failureOf(deleted);
  return failure.kind === "refused" ? refusalOf(ctx, catalog.catalogId, externalId, failure) : failure;
}
