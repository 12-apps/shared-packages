/**
 * What a place must not share: its code among its siblings, its address in
 * the host's scope. The checks before a write, and the re-read after a write
 * that threw, which tells a lost race (another act took the code or address
 * after this one's checks) from a real failure.
 */
import type { TenantPlace, TenantPlacesPort } from '../port';
import type { TenantTree } from '../tree';
import { TenantTreeError } from '../tree/path';
import { TenantPlaceError, type TenantPlaceHooks } from './places-types';

/** Codes compare without capitals (and without locale surprises). */
function sameCode(a: string, b: string): boolean {
  return a.localeCompare(b, 'en', { sensitivity: 'accent' }) === 0;
}

/** What every act reads: the host's port, its hooks and the tree over the same port. */
export interface PlacesContext<Tx> {
  port: TenantPlacesPort<Tx>;
  hooks: TenantPlaceHooks<Tx>;
  tree: TenantTree<Tx>;
  /** Per act (its transaction): the places whose code or parent this act already wrote. */
  written: WeakMap<object, Set<string>>;
}

/** An object or function `tx` can key the act's writes; any other cannot be told apart. */
function actKey(tx: unknown): object | null {
  return (typeof tx === 'object' && tx !== null) || typeof tx === 'function' ? (tx as object) : null;
}

/** Note that this act wrote `id`'s code or parent, so a later re-read never blames it. */
export function markWritten<Tx>(ctx: PlacesContext<Tx>, tx: Tx, id: string): void {
  const key = actKey(tx);
  if (key === null) return;
  const ids = ctx.written.get(key) ?? new Set<string>();
  ids.add(id);
  ctx.written.set(key, ids);
}

/** Refuse `code` when a child of `parentId` other than `selfId` has it, whatever the capitals. */
export async function assertCodeFree<Tx>(
  ctx: PlacesContext<Tx>,
  code: string | null,
  parentId: string | null,
  selfId: string | null,
  tx: Tx,
): Promise<void> {
  if (code === null || parentId === null) return; // roots share no parent
  const clash = codeClash(await ctx.port.placeChildren(parentId, tx), code, selfId);
  if (clash !== undefined) throw codeTaken(code, clash.id);
}

/** The sibling other than `selfId` holding `code`, whatever the capitals. */
function codeClash(siblings: readonly TenantPlace[], code: string, selfId: string | null): TenantPlace | undefined {
  return siblings.find((sibling) => sibling.id !== selfId && sibling.code !== null && sameCode(sibling.code, code));
}

function codeTaken(code: string, holderId: string): TenantPlaceError {
  return new TenantPlaceError('code-taken', `the code "${code}" is already used by "${holderId}" here`, {
    field: 'code',
  });
}

/** Refuse `address` when the host's scope already holds it (the place itself excepted on a move). */
export async function assertAddressFree<Tx>(
  ctx: PlacesContext<Tx>,
  address: string,
  parentId: string | null,
  exceptId: string | null,
  tx: Tx,
): Promise<void> {
  const at = exceptId === null ? { parentId } : { parentId, exceptId };
  if (await ctx.port.addressTaken(address, at, tx)) {
    throw new TenantPlaceError('address-taken', `the address "${address}" is taken`, { field: 'address' });
  }
}

/** What a write must not clash on, re-read when the write throws. */
interface UniqueCheck {
  code: string | null;
  parentId: string | null;
  selfId: string | null;
  address?: string;
}

/**
 * Run the port's write; when it throws (a unique index lost to an act that
 * committed after this one's checks), re-read the code and the address and
 * answer `code-taken` / `address-taken` instead. Anything else is rethrown.
 * The code is re-read with no transaction: after a refused write a Postgres
 * transaction is aborted, and the winner has committed. The address is
 * re-read on `tx`, as the port asks; a re-read that fails rethrows the write's
 * own error, so a real failure stays one.
 */
export async function writeUnique<Tx, T>(
  ctx: PlacesContext<Tx>,
  check: UniqueCheck,
  tx: Tx,
  write: () => Promise<T>,
): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (error instanceof TenantPlaceError || error instanceof TenantTreeError) throw error;
    await explainLostRace(ctx, check, tx);
    throw error;
  }
}

/**
 * The code re-read, outside the act: it sees the committed rows, not this
 * act's own earlier writes. So a clash with a place this act already recoded
 * or moved is not a lost race (the act may have freed that code), and with a
 * `tx` that cannot key the act nothing can be told: both keep the write's
 * own error.
 */
async function codeLostRace<Tx>(ctx: PlacesContext<Tx>, check: UniqueCheck, tx: Tx): Promise<void> {
  const key = actKey(tx);
  const { code, parentId, selfId } = check;
  if (key === null || code === null || parentId === null) return;
  const clash = codeClash(await ctx.port.placeChildren(parentId), code, selfId);
  if (clash === undefined || ctx.written.get(key)?.has(clash.id) === true) return;
  throw codeTaken(code, clash.id);
}

async function explainLostRace<Tx>(ctx: PlacesContext<Tx>, check: UniqueCheck, tx: Tx): Promise<void> {
  const { parentId, selfId, address } = check;
  const reads = [() => codeLostRace(ctx, check, tx)];
  if (address !== undefined) reads.push(() => assertAddressFree(ctx, address, parentId, selfId, tx));
  for (const read of reads) {
    try {
      await read();
    } catch (refusal) {
      if (refusal instanceof TenantPlaceError) throw refusal;
    }
  }
}
