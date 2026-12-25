import type { MarketplaceHttpResponse } from "../core/adapter";
import type { CategoryCallContext, CategoryUpdateResult } from "../core/category-sync-port";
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
export async function updateCategory(ctx: CategoryCallContext, externalId: string, change: { name: string }): Promise<CategoryUpdateResult> {
  const catalog = await catalogOf(ctx);
  if ("kind" in catalog) return catalog;
  const patched = await call(ctx, "PATCH", `${categoriesPath(catalog.catalogId)}/${encodeURIComponent(externalId)}`, { name: change.name });
  if ("kind" in patched) return patched;
  if (ok(patched)) return { kind: "accepted" };
  const failure = failureOf(patched);
  return failure.kind === "refused" ? refusalOf(ctx, catalog.catalogId, externalId, failure) : failure;
}
