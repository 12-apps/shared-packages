import type { CatalogueItem, CatalogueSentItem } from "./catalogue-port";
import type { CatalogueRow } from "./catalogue-store";
import { isConfirmedAs, type StoredCategory } from "./category-behind";
import { categorySyncHost, renamesInPlace, type CategorySyncHost } from "./category-updates";
import type { EngineContext } from "./ports";

/**
 * The publications, each one's last sent category under the name the
 * MARKETPLACE has now for the category the item is in there (FUT-7684). A
 * rename moves that category's name, never the item, and the category rows are
 * the only place that knows it. The "n changes" a store reads and the publish
 * job's own plan both compare what this answers.
 *
 * In the host category's own iFood category, the item has none to send while
 * the marketplace answered to the host's name, or an ask is owed. Otherwise
 * (nobody asked, the marketplace refused, or never answered) it has, from the
 * name on the row; from "" when that is the host's but nobody knows it is
 * there. In another category, a different name was sent and is compared as it
 * was; under the same name, see `elsewhere`. One read of the category rows
 * whatever the number of products, and the asks only when a name is not
 * confirmed as the host's.
 */
export async function underCurrentCategoryNames(
  ctx: EngineContext,
  clientId: string,
  rows: readonly CatalogueRow[],
  items: ReadonlyMap<string, CatalogueItem>,
): Promise<readonly CatalogueRow[]> {
  const db = await ctx.ports.db();
  const placed = rows.flatMap((row): Placed[] => {
    const { hostCategoryId, categoryName: wanted } = items.get(row.productId) ?? {};
    return hostCategoryId && wanted !== undefined && row.sentItem && renamesInPlace(ctx, db, row.provider) ? [{ row, sent: row.sentItem, hostCategoryId, wanted }] : [];
  });
  const host = placed.length > 0 ? categorySyncHost(ctx, db) : null;
  if (!host) return rows;
  const stored = await storedFor(host, clientId, placed);
  const own = new Map(placed.flatMap((item) => {
    const category = ownCategory(item, stored);
    return category ? [[item.row, category] as const] : [];
  }));
  const isThere = ({ row, wanted }: Placed) => isConfirmedAs(own.get(row)!, wanted.trim());
  const asked = placed.every((item) => !own.has(item.row) || isThere(item)) ? new Set<string>() : await askedProviders(host, clientId);
  const names = new Map(placed.map((item) => {
    const { row, wanted } = item;
    const category = own.get(row);
    if (!category) return [row, elsewhere(item, stored)] as const;
    if (!isThere(item) && !asked.has(row.provider)) return [row, knownName(category, wanted)] as const;
    // With no id kept, the words that were sent: whatever a host with no port lists stays listed.
    return [row, item.sent.categoryId === undefined ? item.sent.categoryName : wanted] as const;
  }));
  return rows.map((row) => (row.sentItem && names.has(row) ? { ...row, sentItem: { ...row.sentItem, categoryName: names.get(row)! } } : row));
}

/** A publication that kept what it sent, and the host category its item is in now. */
interface Placed {
  row: CatalogueRow;
  sent: CatalogueSentItem;
  hostCategoryId: string;
  wanted: string;
}

/** What is known of the category's name there, which is not known to be `wanted`: never `wanted` itself. */
const knownName = ({ name }: CategoryName, wanted: string): string => (name === wanted ? "" : name);

const sentAsWanted = ({ sent, wanted }: Placed): boolean => sent.categoryName.trim() === wanted.trim();

const rowOf = ({ row, hostCategoryId }: Placed, stored: readonly CategoryName[]) =>
  stored.find((category) => category.provider === row.provider && category.hostCategoryId === hostCategoryId);

/**
 * The row of the host category when the item is in that very category on the
 * marketplace: the last send kept its id, or kept none (a send from before
 * FUT-7680) and went under the name the host has now. With no id and another
 * name nobody knows whether the item moved or its category was renamed.
 */
function ownCategory(item: Placed, stored: readonly CategoryName[]): CategoryName | undefined {
  const category = rowOf(item, stored);
  if (!category?.externalId) return undefined;
  const { categoryId } = item.sent;
  return (categoryId === undefined ? sentAsWanted(item) : categoryId === category.externalId) ? category : undefined;
}

/**
 * The name to compare for an item that is not known to be in its host
 * category's own: the one it was sent under, unless that is the host's name
 * and the item went into ANOTHER id. A new category may have taken a name
 * freed by a rename, so what counts is that id's name now: "" when no row
 * holds it (the host category has a new id since), and the sent one when the
 * host category has no row, so nothing says otherwise.
 */
function elsewhere(item: Placed, stored: readonly CategoryName[]): string {
  const { row, sent, wanted } = item;
  if (sent.categoryId === undefined || !sentAsWanted(item)) return sent.categoryName;
  const holder = stored.find((category) => category.provider === row.provider && category.externalId === sent.categoryId);
  if (!holder) return rowOf(item, stored) ? "" : sent.categoryName;
  return isConfirmedAs(holder, wanted.trim()) ? sent.categoryName : knownName(holder, wanted);
}

/** The rows of these items' host categories, and of the ids they were last sent into. */
async function storedFor(host: CategorySyncHost, clientId: string, placed: readonly Placed[]): Promise<CategoryName[]> {
  const hostIds = new Set(placed.map(({ hostCategoryId }) => hostCategoryId));
  const sentIds = new Set(placed.flatMap(({ sent }) => sent.categoryId ?? []));
  return (await host.rows.findMany({
    where: { clientId, OR: [{ hostCategoryId: { in: [...hostIds] } }, { externalId: { in: [...sentIds] } }] },
    select: { provider: true, hostCategoryId: true, externalId: true, name: true, renameSentAt: true },
  })) as CategoryName[];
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
