import type { CategoryCallContext, CategoryUpdateResult } from "../core/category-sync-port";
import { categoriesPath } from "./catalogs";
import { call, failureOf, ok, parse, type Failure } from "./catalogue-call";
import { catalogOf, categoryIdsIn } from "./catalogue-category";

/**
 * What a refused update means. iFood's refusal does not say reliably that the
 * category is unknown (`categoryWentStale`), so its list does: an id that is
 * not in it is `gone`. A list that says nothing (refused itself, or not a
 * list) leaves the refusal as it was; one not answered is a retry.
 */
export async function refusalOf(ctx: CategoryCallContext, catalogId: string, externalId: string, refused: Failure): Promise<CategoryUpdateResult> {
  const listed = await call(ctx, "GET", categoriesPath(catalogId));
  if ("kind" in listed) return listed.kind === "retry" ? listed : refused;
  if (!ok(listed)) {
    const failure = failureOf(listed);
    return failure.kind === "retry" ? failure : refused;
  }
  return Array.isArray(parse(listed.body)) && !categoryIdsIn(listed.body).has(externalId) ? { kind: "gone" } : refused;
}

/**
 * Change ONE category in place (FUT-7684):
 * `PATCH /merchants/{id}/catalogs/{catalogId}/categories/{categoryId}`.
 *
 * ESTIMATED: iFood's pages name the method and the path but not the body; the
 * fields are taken to be the create's, so a rename sends `{ name }` alone. If
 * iFood refuses it, the refusal is the answer, in iFood's own words: this
 * never falls back to creating a category.
 */
export const updateCategory = (ctx: CategoryCallContext, externalId: string, change: { name: string }): Promise<CategoryUpdateResult> =>
  patchCategory(ctx, externalId, { name: change.name });

export async function patchCategory(ctx: CategoryCallContext, externalId: string, body: Record<string, string>): Promise<CategoryUpdateResult> {
  const catalog = await catalogOf(ctx);
  if ("kind" in catalog) return catalog;
  const patched = await call(ctx, "PATCH", `${categoriesPath(catalog.catalogId)}/${encodeURIComponent(externalId)}`, body);
  if ("kind" in patched) return patched;
  if (ok(patched)) return { kind: "accepted" };
  const failure = failureOf(patched);
  return failure.kind === "refused" ? refusalOf(ctx, catalog.catalogId, externalId, failure) : failure;
}
