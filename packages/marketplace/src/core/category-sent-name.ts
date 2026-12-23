import type { CatalogueItem, CatalogueSentItem } from "./catalogue-port";
import type { CatalogueRow } from "./catalogue-store";
import { isConfirmedAs, type StoredCategory } from "./category-behind";
import { categorySyncHost, renamesInPlace, type CategorySyncHost } from "./category-updates";
import type { EngineContext } from "./ports";

/**
 * The publications, each one's last sent category under the name the
 * MARKETPLACE has for it when it is still the SAME category there (FUT-7684):
 * the item went into the id stored for its host category, so a rename moves
 * that category's name, never the item, and the category's row is the only
 * place that knows it. The "n changes" a store reads and the publish job's own
 * plan both compare what this answers.
 *
 * The item has no category to send while the sync has the name: the
 * marketplace answered to the host's, or an ask is owed. Otherwise (nobody
 * asked, the marketplace refused, or never answered) it has, from the name on
 * the row; from "" when that is the host's but its answer is still awaited, so
 * nobody knows. An item moved to another category, and one whose last send
 * kept no category id, compare the names as they were sent. One read of the
 * category rows whatever the number of products, and the asks only when one of
 * those names is not confirmed as the host's.
 */
export async function underCurrentCategoryNames(
  ctx: EngineContext,
  clientId: string,
  rows: readonly CatalogueRow[],
  items: ReadonlyMap<string, CatalogueItem>,
): Promise<readonly CatalogueRow[]> {
  const db = await ctx.ports.db();
  const placed = rows.filter((row) => items.get(row.productId)?.hostCategoryId && row.sentItem?.categoryId && renamesInPlace(ctx, db, row.provider));
  const host = placed.length > 0 ? categorySyncHost(ctx, db) : null;
  if (!host) return rows;
  const same = await sameCategories(host, clientId, placed, items);
  const isThere = (row: CatalogueRow) => isConfirmedAs(same.get(row)!, items.get(row.productId)!.categoryName.trim());
  const asked = [...same.keys()].every(isThere) ? new Set<string>() : await askedProviders(host, clientId);
  return rows.map((row) => {
    const category = same.get(row);
    if (!row.sentItem || !category) return row;
    const { categoryName } = items.get(row.productId)!;
    const settled = isThere(row) || asked.has(row.provider);
    return { ...row, sentItem: { ...row.sentItem, categoryName: settled ? categoryName : knownName(category, categoryName) } };
  });
}

/** What is known of the category's name there, which is not known to be `wanted`: never `wanted` itself. */
const knownName = ({ name }: CategoryName, wanted: string): string => (name === wanted ? "" : name);

/** The publications whose item is still in the category it was last sent into, each with that category's row. */
async function sameCategories(
  host: CategorySyncHost,
  clientId: string,
  placed: readonly CatalogueRow[],
  items: ReadonlyMap<string, CatalogueItem>,
): Promise<Map<CatalogueRow, CategoryName>> {
  const hostIdOf = (row: CatalogueRow) => items.get(row.productId)?.hostCategoryId;
  const stored = (await host.rows.findMany({
    where: { clientId, hostCategoryId: { in: [...new Set(placed.map(hostIdOf))] } },
    select: { provider: true, hostCategoryId: true, externalId: true, name: true, renameSentAt: true },
  })) as CategoryName[];
  const byKey = new Map(stored.map((category) => [`${category.provider} ${category.hostCategoryId}`, category]));
  return new Map(
    placed.flatMap((row) => {
      const category = byKey.get(`${row.provider} ${hostIdOf(row)}`);
      return category && category.externalId === row.sentItem?.categoryId ? [[row, category] as const] : [];
    }),
  );
}

type CategoryName = Pick<StoredCategory, "hostCategoryId" | "externalId" | "name" | "renameSentAt"> & { provider: string };

/** The marketplaces an ask is owed on: its run brings every name over. */
async function askedProviders(host: CategorySyncHost, clientId: string): Promise<Set<string>> {
  const asks = (await host.asks.findMany({ where: { clientId, state: "SENDING" }, select: { provider: true } })) as { provider: string }[];
  return new Set(asks.map(({ provider }) => provider));
}

/**
 * What a publish keeps as sent, under the name the marketplace has for the
 * category the item went into, not the one the host has: a rename the
 * marketplace refuses is then still a change to send. `heldAs` is unset where
 * nothing is renamed in place.
 */
export function underHeldCategoryName(sent: CatalogueSentItem, heldAs: string | undefined): CatalogueSentItem {
  return heldAs === undefined || heldAs === sent.categoryName.trim() ? sent : { ...sent, categoryName: heldAs };
}
