import type { CatalogueFailure } from "./catalogue-port";
import { idsUnderRemoval, isUnderRemoval } from "./category-removal-store";
import { categorySyncHost, renamesInPlace } from "./category-updates";
import type { EngineContext, MarketplaceDb } from "./ports";
import type { MarketplaceProvider } from "./types";

/**
 * The marketplace's id for a host category, found or created ONCE per
 * (connection, host category) and reused (FUT-4768, FUT-7680).
 *
 * A push marketplace issues its own category ids, so an adapter finds a
 * category by name and creates it when it is missing. Two products switched
 * on at once into a new category would each miss it and each create it,
 * leaving two categories of the same name in front of the buyer. So the engine
 * stores the id, and the first publish to need it CLAIMS the creation: its
 * row holds the name with no id yet; a second publish meanwhile is told to
 * retry (the job's backoff), and finds the id stored when it does. A claim
 * whose publish died is taken over once it is older than {@link CLAIM_STALE_MS}.
 */

/**
 * A claim older than this was left by a publish that died; another takes it
 * over. Well above three slow marketplace calls, so a live holder on a slow
 * call keeps its claim (a shorter window let a second publish create the
 * category again). A publish that only waited is left PUBLISHING for the
 * sweep, which re-queues it after 10 minutes, so a long window costs nothing.
 */
export const CLAIM_STALE_MS = 3 * 60_000;

/** What one publish learnt about its category, for the job to act on once the call is over. */
export interface CategoryRunState {
  /** Another publish held the creation. */
  waited: boolean;
  /**
   * The host category whose name on the marketplace may not be the host's
   * CURRENT one (FUT-7684): this publish stored its id, under the name the
   * item had when it was read, or found it under another or an unconfirmed
   * name. Only where categories are renamed in place.
   */
  unsure?: string;
  /** The name the marketplace has for the category the item went into, where it is renamed in place. */
  heldAs?: string;
  /** The host category the publish asked for while it is leaving the marketplace (FUT-7685). */
  underRemoval?: string;
}

type CategoryTable = NonNullable<MarketplaceDb["marketplaceCatalogueCategory"]>;
type CategoryKey = ReturnType<typeof keyOf>;

interface CategoryRow {
  externalId: string | null;
  name: string;
  /** Read only where categories are renamed in place: the host may not have the column. */
  renameSentAt?: Date | null;
}

/**
 * The row's key: the host category's id when the item states it (FUT-7680),
 * so a category deleted and re-created under the same name gets a row of its
 * own instead of inheriting the dead one's marketplace id (the host's foreign
 * key drops the row with the category); by name only for an item in no host
 * category (the host's "uncategorised").
 */
function keyOf(connection: { clientId: string; provider: MarketplaceProvider }, name: string, hostCategoryId: string | null | undefined) {
  const base = { clientId: connection.clientId, provider: connection.provider };
  return hostCategoryId ? { ...base, hostCategoryId } : { ...base, hostCategoryId: null, name: name.trim() };
}

/** A row no live holder has: never claimed, or by a claim old enough to be a dead one's (the category sync's asks read it too). */
export const unclaimed = (now: Date) => ({ OR: [{ claimedAt: null }, { claimedAt: { lt: new Date(now.getTime() - CLAIM_STALE_MS) } }] });

/** The same rule on a row already read: whether a live publish is creating the category. */
export const claimIsLive = (claimedAt: Date | null, now: Date): boolean => claimedAt !== null && claimedAt.getTime() >= now.getTime() - CLAIM_STALE_MS;

/** Take the creation of this category, or learn someone else holds it. */
async function claim(table: CategoryTable, key: CategoryKey, name: string, row: CategoryRow | null, now: Date): Promise<boolean> {
  if (!row) {
    try {
      await table.create({ data: { ...key, name, claimedAt: now } });
      return true;
    } catch (error) {
      if ((error as { code?: string }).code === "P2002") return false;
      throw error;
    }
  }
  const moved = await table.updateMany({
    // Under this name only: a row renamed since is not this publish's to claim (FUT-7680).
    where: { ...key, name, externalId: null, ...unclaimed(now) },
    data: { claimedAt: now },
  });
  return moved.count > 0;
}

/**
 * Store the id this publish resolved, or release its claim. Only this
 * publish's own claim (`claimedAt` it set) is released: one taken over
 * meanwhile stays its new holder's.
 */
async function release(
  table: CategoryTable,
  key: CategoryKey,
  { name, claimedAt, keepsId }: { name: string; claimedAt: Date; keepsId: boolean },
  id: string | null,
): Promise<void> {
  if (id !== null) {
    // The category was just found or created under this name, so no earlier rename's answer is awaited any more.
    const confirmed = keepsId ? { renameSentAt: null } : {};
    // Under this name only: a row renamed meanwhile never takes this name's id (FUT-7680).
    await table.updateMany({ where: { ...key, name, externalId: null }, data: { externalId: id, claimedAt: null, ...confirmed } });
    return;
  }
  await table.updateMany({ where: { ...key, name, externalId: null, claimedAt }, data: { claimedAt: null } });
}

/**
 * The stored row, with its id dropped when the host renamed the category
 * since: the marketplace's category still carries the old name, so the new
 * name is found or created, as a name-keyed row did before (FUT-7680). Only
 * the row still under the OLD name is reset: a publish that met the rename
 * first may already hold the claim on the new name, and resetting it again
 * would let two publishes create the category. One that loses that race reads
 * the row again and goes on from it (claim or retry). A row under a LIVE claim
 * is never reset: "another name" may be the newer one, and a publish still
 * holding the old name would wipe the claim of the one creating the category
 * under the new name (FUT-7700). It retries, with the item as it is by then.
 *
 * Where the sync renames categories in place (`keepsId`, FUT-7684), a row that
 * has an id is answered as it is, whatever its name: the category is the same
 * one, and its name on the marketplace is the sync's to bring over.
 */
async function storedRow(
  table: CategoryTable,
  key: CategoryKey,
  name: string,
  now: Date,
  keepsId: boolean,
): Promise<CategoryRow | null | typeof RENAMED_MEANWHILE> {
  const select = { externalId: true, name: true, ...(keepsId ? { renameSentAt: true } : {}) };
  const read = async () => (await table.findFirst({ where: key, select })) as CategoryRow | null;
  const row = await read();
  if (!row || isUsable(row, name, keepsId)) return row;
  // A row read with no id may have got one since: kept ids are never dropped here.
  const idless = keepsId ? { externalId: null } : {};
  const reset = await table.updateMany({ where: { ...key, name: row.name, ...idless, ...unclaimed(now) }, data: { name, externalId: null, claimedAt: null } });
  if (reset.count > 0) return { name, externalId: null };
  const again = await read();
  // Claimed under the other name, or renamed again meanwhile (the item this
  // publish holds was read before that rename): it must not claim the row, or
  // it would store its name's id on a row under another name. Its job retries
  // with the item as it is.
  return again && isUsable(again, name, keepsId) ? again : RENAMED_MEANWHILE;
}

/** Whether a publish holding `name` goes on from this row: it is under that name, or its id is kept whatever its name. */
const isUsable = (row: CategoryRow, name: string, keepsId: boolean): boolean => row.name === name || (keepsId && Boolean(row.externalId));

/** {@link storedRow}'s answer when the row is under a name this publish does not hold. */
const RENAMED_MEANWHILE = "renamed meanwhile" as const;

const NONE_HELD: ReadonlySet<string> = new Set();

/**
 * The marketplace ids the connection's categories hold, for a find by name to
 * skip (FUT-7684): one renamed here and not there yet still has its old name on
 * the marketplace, and a new category of that name is not it. A row under this
 * same name with no host category is not another category's: it was stored
 * before the host stated ids (FUT-7680), and its id is adopted, unless a host
 * category holds it too. Empty where nothing is renamed in place.
 */
async function heldIds(ctx: EngineContext, db: MarketplaceDb, { clientId, provider }: { clientId: string; provider: MarketplaceProvider }, name: string) {
  const host = renamesInPlace(ctx, db, provider) ? categorySyncHost(ctx, db) : null;
  if (!host) return NONE_HELD;
  const rows = (await host.rows.findMany({
    where: { clientId, provider, externalId: { not: null } },
    select: { externalId: true, hostCategoryId: true, name: true },
  })) as { externalId: string; hostCategoryId: string | null; name: string }[];
  const held = rows.filter((row) => row.hostCategoryId !== null || row.name !== name).map(({ externalId }) => externalId);
  return new Set([...held, ...(await idsUnderRemoval(ctx, db, { clientId, provider }))]);
}

/** What the adapter's find or create came to. A call that never got an answer (a timeout) is a retry, like every outbound call. */
async function answerOf(resolve: () => Promise<{ id: string } | CatalogueFailure>): Promise<{ id: string } | CatalogueFailure> {
  try {
    return await resolve();
  } catch (error) {
    return { kind: "retry", reason: error instanceof Error ? error.message : String(error) };
  }
}

/** Tell the job which name the category has on the marketplace: the row's, or, just found or created (`row` null), the item's. */
function noteName(
  state: CategoryRunState,
  { keepsId, hostCategoryId }: { keepsId: boolean; hostCategoryId: string | null | undefined },
  row: CategoryRow | null,
  name: string,
): void {
  if (row?.name !== name || row.renameSentAt) state.unsure = keepsId && hostCategoryId ? hostCategoryId : undefined;
  state.heldAs = keepsId ? row?.name : undefined;
}

/** Whether the item's host category is leaving the marketplace. Never for an item in none: that is where its products go. */
async function isLeaving(ctx: EngineContext, db: MarketplaceDb, connection: Parameters<typeof isUnderRemoval>[2], hostCategoryId: string | null | undefined, state: CategoryRunState) {
  if (!hostCategoryId || !(await isUnderRemoval(ctx, db, connection, hostCategoryId))) return false;
  state.waited = true;
  state.underRemoval = hostCategoryId;
  return true;
}

/**
 * The category's id: the stored one, else `resolve()` (the adapter's find or
 * create) run under this publish's claim and stored. A host without the
 * category table resolves every time, unserialized, as before it.
 */
export async function resolveCategory(
  ctx: EngineContext,
  connection: { clientId: string; provider: MarketplaceProvider },
  name: string,
  resolve: (held: ReadonlySet<string>) => Promise<{ id: string } | CatalogueFailure>,
  state: CategoryRunState = { waited: false },
  hostCategoryId?: string | null,
): Promise<{ id: string } | CatalogueFailure> {
  const db = await ctx.ports.db();
  const table = db.marketplaceCatalogueCategory;
  if (!table) return resolve(NONE_HELD);
  const key = keyOf(connection, name, hostCategoryId);
  const trimmed = name.trim();
  const now = ctx.ports.clock.now();
  const keepsId = renamesInPlace(ctx, db, connection.provider);
  const row = await storedRow(table, key, trimmed, now, keepsId);
  if (row === RENAMED_MEANWHILE) {
    // It waits for another publish, like a lost claim: its last attempt is left to the sweep, not failed.
    state.waited = true;
    return { kind: "retry", reason: `the category "${trimmed}" was renamed meanwhile` };
  }
  if (await isLeaving(ctx, db, connection, hostCategoryId, state)) return { kind: "retry", reason: `the category "${trimmed}" is leaving the marketplace` };
  const inPlace = { keepsId, hostCategoryId };
  if (row?.externalId) {
    noteName(state, inPlace, row, trimmed);
    return { id: row.externalId };
  }
  if (!(await claim(table, key, trimmed, row, now))) {
    state.waited = true;
    return { kind: "retry", reason: `another publish is creating the category "${trimmed}"` };
  }
  const result = await answerOf(async () => resolve(await heldIds(ctx, db, connection, trimmed)));
  // The claim is released whatever happened, so the next attempt (this
  // publish's or another's) goes on at once instead of waiting it out.
  await release(table, key, { name: trimmed, claimedAt: now, keepsId }, "id" in result ? result.id : null);
  if ("id" in result) noteName(state, inPlace, null, trimmed);
  return result;
}

/**
 * Forget a stored category id the marketplace no longer has, so the next
 * resolve finds or creates it again. Only while the row still holds `staleId`
 * (FUT-7698): several items of the gone category are published at once, and a
 * row another publish has claimed or resolved again since is left to it, or its
 * live claim would be wiped and the category created twice. An adapter that
 * states no `staleId` forgets whichever id is stored, never a claim.
 */
export async function forgetCategory(
  ctx: EngineContext,
  connection: { clientId: string; provider: MarketplaceProvider },
  name: string,
  hostCategoryId?: string | null,
  staleId?: string,
): Promise<void> {
  const table = (await ctx.ports.db()).marketplaceCatalogueCategory;
  if (!table) return;
  await table.updateMany({ where: { ...keyOf(connection, name, hostCategoryId), externalId: staleId ?? { not: null } }, data: { externalId: null, claimedAt: null } });
}
