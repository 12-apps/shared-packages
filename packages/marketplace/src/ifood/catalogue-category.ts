import type { MarketplaceHttpResponse } from "../core/adapter";
import type { CatalogueCallContext, CatalogueItem, CatalogueItemOut } from "../core/catalogue-port";
import type { CategoryCallContext } from "../core/category-sync-port";
import { categoriesPath, defaultCatalogIdIn } from "./catalogs";
import { call, failureOf, ok, parse, type Failure } from "./catalogue-call";

/**
 * The iFood category an item goes into (FUT-4768): found by name in the
 * merchant's DEFAULT catalog, else created, and stored by the engine; and how
 * a stored one that iFood no longer has is told apart (FUT-7680). Split out of
 * `./catalogue.ts`.
 */

/** The id of the category named `name`, from a category list, never one in `held`. ESTIMATED: the list answers an array of `{ id, name }`. */
function categoryIdIn(body: string, name: string, held: ReadonlySet<string> = new Set()): string | null {
  const parsed = parse(body);
  if (!Array.isArray(parsed)) return null;
  const wanted = name.trim().toLowerCase();
  const found = parsed.find(
    (entry: unknown) =>
      typeof entry === "object" &&
      entry !== null &&
      String((entry as { name?: unknown }).name ?? "").trim().toLowerCase() === wanted &&
      !held.has(String((entry as { id?: unknown }).id)),
  ) as { id?: unknown } | undefined;
  return typeof found?.id === "string" ? found.id : null;
}

/** The merchant's DEFAULT catalog id, or the failure that ends the publish. */
export async function catalogOf(ctx: CategoryCallContext): Promise<{ catalogId: string } | Failure> {
  const listed = await call(ctx, "GET", "catalogs");
  if ("kind" in listed) return listed;
  if (!ok(listed)) return failureOf(listed);
  const catalogId = defaultCatalogIdIn(listed.body);
  return catalogId === null
    ? { kind: "refused", status: listed.status, message: `no DEFAULT catalog: ${listed.body.slice(0, 200)}` }
    : { catalogId };
}

/** The category named `name` in the catalog, or null; the failure that ended the read otherwise. */
async function findCategoryIn(ctx: CatalogueCallContext, catalogId: string, name: string, held: ReadonlySet<string> | undefined): Promise<{ id: string | null } | Failure> {
  const listed = await call(ctx, "GET", categoriesPath(catalogId));
  if ("kind" in listed) return listed;
  if (!ok(listed)) return failureOf(listed);
  return { id: categoryIdIn(listed.body, name, held) };
}

/**
 * Find the category by name, else create it, then read the list again and
 * adopt the first of that name: a POST whose answer was lost and was retried
 * is found rather than created twice. The engine runs this once per
 * (connection, name) at a time and stores the id (`ctx.category`). A
 * `catalogId` this publish already read is reused rather than read again.
 */
async function findOrCreateCategory(ctx: CatalogueCallContext, name: string, held: ReadonlySet<string> | undefined, catalogId?: string): Promise<{ id: string } | Failure> {
  const catalog = catalogId === undefined ? await catalogOf(ctx) : { catalogId };
  if ("kind" in catalog) return catalog;
  const found = await findCategoryIn(ctx, catalog.catalogId, name, held);
  if ("kind" in found) return found;
  return found.id ? { id: found.id } : createCategoryIn(ctx, catalog.catalogId, name, held);
}

/** Create the category in the catalog, then adopt the first of that name the list answers. */
async function createCategoryIn(ctx: CatalogueCallContext, catalogId: string, name: string, held: ReadonlySet<string> | undefined): Promise<{ id: string } | Failure> {
  const created = await call(ctx, "POST", categoriesPath(catalogId), { name, status: "AVAILABLE", template: "DEFAULT" });
  if ("kind" in created) return created;
  if (!ok(created)) return failureOf(created);
  const id = (parse(created.body) as { id?: unknown } | null)?.id;
  if (typeof id !== "string") return { kind: "retry", reason: "iFood created the category without an id" };
  // ESTIMATED: the list answers categories in creation order, so the first match is the oldest.
  const again = await findCategoryIn(ctx, catalogId, name, held);
  return "id" in again && again.id ? { id: again.id } : { id };
}

/** The item's category, keyed by the host's category id when it states one (FUT-7680). */
type CategoryOf = Pick<CatalogueItem, "categoryName" | "hostCategoryId">;

export const categoryId = (ctx: CatalogueCallContext, item: CategoryOf, catalogId?: string): Promise<{ id: string } | Failure> =>
  ctx.category(item.categoryName, (held) => findOrCreateCategory(ctx, item.categoryName, held, catalogId), item.hostCategoryId);

/** Whether iFood still has the category a refused PUT was sent with; null when its list does not say. */
async function stillThere(ctx: CatalogueCallContext, catalogId: string, name: string, used: string): Promise<boolean | null> {
  const listed = await call(ctx, "GET", categoriesPath(catalogId));
  if ("kind" in listed || !ok(listed)) return null;
  if (!ctx.categoriesRenamedInPlace) return categoryIdIn(listed.body, name) === used;
  return Array.isArray(parse(listed.body)) ? categoryIdsIn(listed.body).has(used) : null;
}

/**
 * Whether a refused PUT was refused because the stored category is gone (the
 * store deleted it on iFood's portal, FUT-7680): iFood's refusal does not say
 * reliably which id was unknown, so on ANY final refusal (a 4xx that is not
 * the token's 401 or the rate limit's 429, both retried elsewhere) the list is
 * read again, and a category of that name with another id, or none at all,
 * means the stored one is stale. The status iFood answers for an unknown
 * category is not pinned (it was ESTIMATED 400 or 404, and a refusal on QA on
 * 2026-12-21 named the old id yet did not recover), so no status is assumed.
 * Where the category sync renames in place (FUT-7684) the name may be behind,
 * and only the id's absence from the list says so.
 * When the list cannot be read, a refusal whose body names the id it was sent
 * is taken as stale too. Answers the catalog it read when it could, so the find
 * again reads no second `/catalogs` (FUT-6257); null when not stale.
 */
export async function categoryWentStale(
  ctx: CatalogueCallContext,
  put: MarketplaceHttpResponse,
  name: string,
  used: string,
): Promise<{ catalogId?: string } | null> {
  if (failureOf(put).kind !== "refused") return null;
  const namesUsed = put.body.includes(used);
  const catalog = await catalogOf(ctx);
  if ("kind" in catalog) return namesUsed ? {} : null;
  const there = await stillThere(ctx, catalog.catalogId, name, used);
  return (there ?? !namesUsed) ? null : catalog;
}

/** The `PUT /items` answer and the category id it was sent with. */

/** Every category id a category list answers. */
export function categoryIdsIn(body: string): Set<string> {
  const parsed = parse(body);
  if (!Array.isArray(parsed)) return new Set();
  return new Set(parsed.map((entry: unknown) => (entry as { id?: unknown } | null)?.id).filter((id): id is string => typeof id === "string"));
}

/**
 * Whether a PATCH-only publish must send the whole item first (FUT-7680).
 * iFood answers 200 to a PATCH for an item it no longer has, so a PATCH alone
 * would stamp as sent an item that is not on iFood. The category list is read
 * (one read, which also serves as the find for a host with no category table)
 * and the whole item goes first when:
 * - the category stored now is not in it: the store deleted it on iFood's
 *   portal, so it is forgotten and found or created again;
 * - no category of the item's name existed, so it was just created;
 * - the item was last sent into another category id (`sentItem.categoryId`):
 *   another publish re-created the category, or the host re-created it.
 * A publish from before FUT-7680 (no `categoryId` kept) goes whole only when
 * its category is gone.
 */
export async function categoryMoved(ctx: CatalogueCallContext, item: CatalogueItemOut): Promise<boolean | Failure> {
  const catalog = await catalogOf(ctx);
  if ("kind" in catalog) return catalog;
  const listed = await call(ctx, "GET", categoriesPath(catalog.catalogId));
  if ("kind" in listed) return listed;
  if (!ok(listed)) return failureOf(listed);
  let created = false;
  const now = await ctx.category(
    item.categoryName,
    async (held) => {
      const byName = categoryIdIn(listed.body, item.categoryName, held);
      if (byName !== null) return { id: byName };
      created = true;
      return createCategoryIn(ctx, catalog.catalogId, item.categoryName, held);
    },
    item.hostCategoryId,
  );
  if ("kind" in now) return now;
  if (created) return true;
  if (!categoryIdsIn(listed.body).has(now.id)) {
    await ctx.forgetCategory(item.categoryName, item.hostCategoryId, now.id);
    return true;
  }
  const sentId = item.sentItem?.categoryId;
  return sentId !== undefined && sentId !== now.id;
}
