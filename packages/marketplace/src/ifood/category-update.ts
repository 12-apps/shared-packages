import type { CategoryCallContext, CategoryUpdateResult } from "../core/category-sync-port";
import { categoriesPath } from "./catalogs";
import { call, failureOf, ok } from "./catalogue-call";
import { catalogOf } from "./catalogue-category";

/**
 * Change ONE category in place (FUT-7684):
 * `PATCH /merchants/{id}/catalogs/{catalogId}/categories/{categoryId}`.
 *
 * ESTIMATED: iFood's pages name the method and the path but not the body; the
 * fields are taken to be the create's, so a rename sends `{ name }` alone. If
 * iFood refuses it, the refusal is the answer, in iFood's own words: this
 * never falls back to creating a category.
 */
export async function updateCategory(ctx: CategoryCallContext, externalId: string, change: { name: string }): Promise<CategoryUpdateResult> {
  const catalog = await catalogOf(ctx);
  if ("kind" in catalog) return catalog;
  const patched = await call(ctx, "PATCH", `${categoriesPath(catalog.catalogId)}/${encodeURIComponent(externalId)}`, { name: change.name });
  if ("kind" in patched) return patched;
  return ok(patched) ? { kind: "accepted" } : failureOf(patched);
}
