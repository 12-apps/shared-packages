import type { CatalogueItem, CatalogueSentItem } from "./catalogue-port";
import type { CatalogueRow } from "./catalogue-store";
import { isConfirmedAs, type FreedName, type StoredCategory } from "./category-behind";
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
 * was; under the same name, see `elsewhere`. An item whose last send kept no
 * id lists all that a host with no categories port lists, and one change more:
 * see `freedSince`. One read of the category rows whatever the number of
 * products, and at most one of the asks: when a name is not confirmed as the
 * host's, or an item kept no id.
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
  const kept = placed.some(sentWithNoId) ? await asksOf(host, clientId) : null;
  const stored = await storedFor(host, clientId, placed, freedIn(kept ?? []));
  const own = new Map(placed.flatMap((item) => {
    const category = ownCategory(item, stored);
    return category ? [[item.row, category] as const] : [];
  }));
  const isThere = ({ row, wanted }: Placed) => isConfirmedAs(own.get(row)!, wanted.trim());
  const asks = kept ?? (placed.every((item) => !own.has(item.row) || isThere(item)) ? [] : await asksOf(host, clientId));
  // The marketplaces an ask is owed on: its run brings every name over.
  const asked = new Set(asks.flatMap(({ provider, state }) => (state === "SENDING" ? [provider] : [])));
  const names = new Map(placed.map((item) => {
    const { row, wanted } = item;
    const category = own.get(row);
    const since = freedSince(item, stored, freedIn(asks));
    if (since !== undefined) return [row, since] as const;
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

/** Whether only the name says which category the item went into, and it is the one the host has now. */
const sentWithNoId = (item: Placed): boolean => item.sent.categoryId === undefined && sentAsWanted(item);

/** As a marketplace finds a category by its name. */
const sameName = (one: string, other: string): boolean => one.trim().toLowerCase() === other.trim().toLowerCase();

/**
 * The name to list for an item sent with no category id, under the name its
 * host category has now, when a rename took that name off ANOTHER marketplace
 * category since: the item may be in that one, so what it is called now is
 * listed, "" when that is not known. Undefined when no such rename is on
 * record. Never `wanted`, so it can only add a change; one that is not true
 * ends with the item's next publish, which keeps the id.
 */
function freedSince(item: Placed, stored: readonly CategoryName[], freed: readonly Freed[]): string | undefined {
  if (!sentWithNoId(item)) return undefined;
  const { provider } = item.row;
  const ownId = rowOf(item, stored)?.externalId;
  const other = freed.find((entry) => entry.provider === provider && entry.externalId !== ownId && sameName(entry.name, item.wanted));
  if (!other) return undefined;
  const holder = stored.find((category) => category.provider === provider && category.externalId === other.externalId);
  return holder ? knownName(holder, item.wanted) : "";
}

/** The rows of these items' host categories, of the ids they were last sent into, and of the ids a rename took a name off. */
async function storedFor(host: CategorySyncHost, clientId: string, placed: readonly Placed[], freed: readonly Freed[]): Promise<CategoryName[]> {
  const hostIds = new Set(placed.map(({ hostCategoryId }) => hostCategoryId));
  const sentIds = new Set([...placed.flatMap(({ sent }) => sent.categoryId ?? []), ...freed.map(({ externalId }) => externalId)]);
  return (await host.rows.findMany({
    where: { clientId, OR: [{ hostCategoryId: { in: [...hostIds] } }, { externalId: { in: [...sentIds] } }] },
    select: { provider: true, hostCategoryId: true, externalId: true, name: true, renameSentAt: true },
  })) as CategoryName[];
}

type CategoryName = Pick<StoredCategory, "hostCategoryId" | "externalId" | "name" | "renameSentAt"> & { provider: string };

type Freed = FreedName & { provider: string };

interface Ask {
  provider: string;
  state: string;
  freedNames: FreedName[];
}

/** The store's ask on each marketplace. */
const asksOf = async (host: CategorySyncHost, clientId: string): Promise<Ask[]> =>
  (await host.asks.findMany({ where: { clientId }, select: { provider: true, state: true, freedNames: true } })) as Ask[];

const freedIn = (asks: readonly Ask[]): Freed[] => asks.flatMap(({ provider, freedNames }) => freedNames.map((freed) => ({ ...freed, provider })));

/**
 * What a publish keeps as sent, under the name the marketplace has for the
 * category the item went into, not the one the host has: a rename the
 * marketplace refuses is then still a change to send. `heldAs` is unset where
 * nothing is renamed in place.
 */
export function underHeldCategoryName(sent: CatalogueSentItem, heldAs: string | undefined): CatalogueSentItem {
  return heldAs === undefined || heldAs === sent.categoryName.trim() ? sent : { ...sent, categoryName: heldAs };
}
