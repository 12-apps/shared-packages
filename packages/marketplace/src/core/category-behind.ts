import type { HostCategory } from "./category-sync-port";
import type { CategoryRowsTable } from "./category-updates";
import type { MarketplaceProvider } from "./types";

/**
 * Which categories are behind the host's names on one marketplace (FUT-7684).
 *
 * `name` on the row is the name the marketplace ANSWERED to, and
 * `renameSentAt` says when it is not even that: a rename went out then and
 * nobody read its answer, so the marketplace may have either name. Such a row
 * is behind whatever its name says, and the next sync sends the host's.
 */

/** A stored category: the host's id, the marketplace's (null until a publish found or created it), and the name the marketplace has. */
export interface StoredCategory {
  id: string;
  hostCategoryId: string | null;
  externalId: string | null;
  name: string;
  claimedAt: Date | null;
  renameSentAt: Date | null;
}

/** A name a rename took off a marketplace category, and that category's id there. */
export interface FreedName {
  name: string;
  externalId: string;
}

export interface Rename {
  row: StoredCategory;
  name: string;
  /** Another row of the connection holds the same marketplace id. */
  shared: boolean;
}

export async function storedCategories(rows: CategoryRowsTable, connection: { clientId: string; provider: MarketplaceProvider }): Promise<StoredCategory[]> {
  return (await rows.findMany({
    where: { clientId: connection.clientId, provider: connection.provider },
    select: { id: true, hostCategoryId: true, externalId: true, name: true, claimedAt: true, renameSentAt: true },
  })) as StoredCategory[];
}

/** Whether the marketplace is known to call this category `name`. */
export const isConfirmedAs = (row: Pick<StoredCategory, "name" | "renameSentAt">, name: string): boolean => row.name === name && !row.renameSentAt;

/** The categories whose marketplace name is behind the host's, in the menu's order. */
export function renamesOwed(categories: readonly HostCategory[], stored: readonly StoredCategory[]): Rename[] {
  const shared = sharedIds(stored);
  const byHostId = new Map(stored.map((row) => [row.hostCategoryId, row]));
  return categories.flatMap((category) => {
    const row = byHostId.get(category.id);
    const name = category.name.trim();
    if (!row || name === "") return [];
    // A row with no id is no category there yet, so no answer is awaited about its name.
    const behind = row.externalId === null ? row.name !== name : !isConfirmedAs(row, name);
    return behind ? [{ row, name, shared: row.externalId !== null && shared.has(row.externalId) }] : [];
  });
}

/**
 * The marketplace ids more than one row of the connection holds (possible
 * since before FUT-7684: a new category adopted another's by its name).
 * Renaming one would rename the other host category's too.
 */
function sharedIds(stored: readonly StoredCategory[]): Set<string> {
  const ids = stored.flatMap(({ externalId }) => (externalId === null ? [] : [externalId]));
  return new Set(ids.filter((id, index) => ids.indexOf(id) !== index));
}
