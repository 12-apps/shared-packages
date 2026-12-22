import type { CatalogueItem } from "./catalogue-port";
import type { CatalogueRow } from "./catalogue-store";
import { categorySyncHost, renamesInPlace } from "./category-updates";
import type { EngineContext } from "./ports";

/**
 * The publications, each one's last sent category under the name the host has
 * now when it is still the SAME category there (FUT-7684): the item went into
 * the id stored for its host category, so a rename is the sync's to bring over
 * and leaves the item nothing to send. The "n changes" a store reads and the
 * publish job's own plan both compare what this answers. An item moved to
 * another category keeps the change, as does one whose last send kept no
 * category id. The category rows are read only when some category's name differs.
 */
export async function underCurrentCategoryNames(
  ctx: EngineContext,
  clientId: string,
  rows: readonly CatalogueRow[],
  items: ReadonlyMap<string, CatalogueItem>,
): Promise<readonly CatalogueRow[]> {
  const db = await ctx.ports.db();
  const renamed = rows.filter((row) => {
    const item = items.get(row.productId);
    const differs = item?.hostCategoryId && row.sentItem?.categoryId && row.sentItem.categoryName !== item.categoryName;
    return differs && renamesInPlace(ctx, db, row.provider);
  });
  const host = renamed.length > 0 ? categorySyncHost(ctx, db) : null;
  if (!host) return rows;
  const hostIds = [...new Set(renamed.map((row) => items.get(row.productId)?.hostCategoryId))];
  const stored = (await host.rows.findMany({
    where: { clientId, hostCategoryId: { in: hostIds } },
    select: { provider: true, hostCategoryId: true, externalId: true },
  })) as { provider: string; hostCategoryId: string; externalId: string | null }[];
  const ids = new Map(stored.map((row) => [`${row.provider} ${row.hostCategoryId}`, row.externalId]));
  return rows.map((row) => {
    const item = items.get(row.productId);
    if (!item || !row.sentItem || !renamed.includes(row)) return row;
    const same = ids.get(`${row.provider} ${item.hostCategoryId}`) === row.sentItem.categoryId;
    return same ? { ...row, sentItem: { ...row.sentItem, categoryName: item.categoryName } } : row;
  });
}
