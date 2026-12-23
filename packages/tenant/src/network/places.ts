/**
 * The network's places: the rules over the host's tree of places (a network
 * at the root, groups inside it at any depth, units as the leaves), through
 * the host's `TenantPlacesPort` only. The package owns no place row: it reads,
 * validates and plans; the host stores.
 *
 * EVERY ACT RUNS IN THE CALLER'S TRANSACTION. Create, rename, set a code,
 * move and delete each take the host's `tx`, required, and hand it to every
 * port call and every host hook of the act. A refusal is thrown before any
 * write; a hook that throws is rethrown as is, so the caller's transaction
 * rolls back everything the act wrote (the package never commits or rolls
 * back itself).
 *
 * THE HOST'S HOOKS (all optional): before and after a create, before and
 * after a move, before a delete. A before-hook runs after the package's own
 * checks and before the first write; an after-hook runs after the last write,
 * still inside the transaction. The after-move hook carries the moved place
 * and both parents, so the host audits the move on the moved place.
 */
import type { TenantPlace, TenantPlaceDraft, TenantPlaceKind, TenantPlacesPort } from '../port';
import { TENANT_PLACES_PORT_METHODS, TENANT_TREE_PORT_METHODS } from '../port';
import { createTenantTree, type TenantTree } from '../tree';
import { TenantTreeError, assertSegment, childPath, depthOf, isWithin, rootPath, validateNode } from '../tree/path';
import { TenantConfigError } from '../validate';
import {
  TENANT_PLACE_HOOKS,
  TenantPlaceError,
  type TenantPlaceCreate,
  type TenantPlaceHooks,
  type TenantPlaces,
  type TenantPlacesOptions,
} from './places-types';

export {
  TENANT_PLACE_HOOKS,
  TenantPlaceError,
  type TenantPlaceCreate,
  type TenantPlaceErrorCode,
  type TenantPlaceHooks,
  type TenantPlaces,
  type TenantPlacesOptions,
} from './places-types';


function assertPlacesPort(port: unknown): asserts port is TenantPlacesPort {
  if (port === null || typeof port !== 'object') {
    throw new TenantConfigError('places', 'must be the places port object');
  }
  const bag = port as Record<string, unknown>;
  for (const method of [...TENANT_TREE_PORT_METHODS, ...TENANT_PLACES_PORT_METHODS]) {
    if (bag[method] === undefined || bag[method] === null) {
      throw new TenantConfigError(`places.${method}`, 'is required and missing');
    }
    if (typeof bag[method] !== 'function') {
      throw new TenantConfigError(`places.${method}`, 'must be a function');
    }
  }
}

function assertHooks(hooks: unknown): void {
  if (hooks === undefined) return;
  if (hooks === null || typeof hooks !== 'object') {
    throw new TenantConfigError('places.hooks', 'must be an object, or be left out');
  }
  const bag = hooks as Record<string, unknown>;
  for (const name of TENANT_PLACE_HOOKS) {
    if (bag[name] !== undefined && typeof bag[name] !== 'function') {
      throw new TenantConfigError(`places.hooks.${name}`, 'must be a function, or be left out');
    }
  }
}

const KIND_SET: ReadonlySet<string> = new Set<TenantPlaceKind>(['network', 'group', 'unit']);

/** Hold a place the host returned to its own row (the tree's rules, plus its fields). */
function validatePlace(place: TenantPlace): TenantPlace {
  validateNode(place);
  if (!KIND_SET.has(place.kind)) {
    throw new TenantTreeError('corrupt-path', `place "${place.id}" has the unknown kind ${JSON.stringify(place.kind)}`);
  }
  return place;
}

function requireText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new TenantPlaceError('invalid', `"${field}" must be a non-empty string`, { field });
  }
  return value.trim();
}

/** The code as stored: trimmed, null when absent or blank. */
function normalCode(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') {
    throw new TenantPlaceError('invalid', '"code" must be a string or null', { field: 'code' });
  }
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

/** Codes compare without capitals (and without locale surprises). */
function sameCode(a: string, b: string): boolean {
  return a.localeCompare(b, 'en', { sensitivity: 'accent' }) === 0;
}

/** Where a kind may sit: a network only as a root; a group or a unit only under a network or a group. */
function assertPlacement(kind: TenantPlaceKind, parent: TenantPlace | null): void {
  if (kind === 'network') {
    if (parent !== null) {
      throw new TenantPlaceError('kind', 'a network is always a root', { field: 'parentId' });
    }
    return;
  }
  if (parent === null) {
    throw new TenantPlaceError('kind', `a ${kind} needs a parent`, { field: 'parentId' });
  }
  if (parent.kind === 'unit') {
    throw new TenantPlaceError('kind', `nothing sits below the unit "${parent.id}"`, { field: 'parentId' });
  }
}

/** Shallowest first, then by id. */
function byDepth(a: TenantPlace, b: TenantPlace): number {
  return depthOf(a.path) - depthOf(b.path) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** What every act reads: the host's port, its hooks and the tree over the same port. */
interface PlacesContext<Tx> {
  port: TenantPlacesPort<Tx>;
  hooks: TenantPlaceHooks<Tx>;
  tree: TenantTree<Tx>;
}

/** One place by id, held to its row; a missing one is refused, named by `field` when given. */
async function readPlace<Tx>(
  ctx: PlacesContext<Tx>,
  id: string,
  tx: Tx | undefined,
  field?: string,
): Promise<TenantPlace> {
  assertSegment(id);
  const place = await ctx.port.place(id, tx);
  if (place === null) {
    throw new TenantPlaceError('unknown-place', `no place "${id}"`, field === undefined ? {} : { field });
  }
  return validatePlace(place);
}

/** The parent a place goes under: none for a root, else the place `parentId` names. */
async function readParent<Tx>(
  ctx: PlacesContext<Tx>,
  parentId: string | null | undefined,
  tx: Tx,
): Promise<TenantPlace | null> {
  if (parentId === null || parentId === undefined) return null;
  return readPlace(ctx, parentId, tx, 'parentId');
}

/** Refuse `code` when a child of `parentId` other than `selfId` has it, whatever the capitals. */
async function assertCodeFree<Tx>(
  ctx: PlacesContext<Tx>,
  code: string | null,
  parentId: string | null,
  selfId: string | null,
  tx: Tx | undefined,
): Promise<void> {
  if (code === null || parentId === null) return; // roots share no parent
  const siblings = await ctx.port.placeChildren(parentId, tx);
  const clash = siblings.find((sibling) => sibling.id !== selfId && sibling.code !== null && sameCode(sibling.code, code));
  if (clash !== undefined) {
    throw new TenantPlaceError('code-taken', `the code "${code}" is already used by "${clash.id}" here`, {
      field: 'code',
    });
  }
}

/** Refuse `address` when the host's scope already holds it (the place itself excepted on a move). */
async function assertAddressFree<Tx>(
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
async function writeUnique<Tx, T>(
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

async function explainLostRace<Tx>(ctx: PlacesContext<Tx>, check: UniqueCheck, tx: Tx): Promise<void> {
  const { code, parentId, selfId, address } = check;
  const reads = [() => assertCodeFree(ctx, code, parentId, selfId, undefined)];
  if (address !== undefined) reads.push(() => assertAddressFree(ctx, address, parentId, selfId, tx));
  for (const read of reads) {
    try {
      await read();
    } catch (refusal) {
      if (refusal instanceof TenantPlaceError) throw refusal;
    }
  }
}

/** The create input's own fields, checked and cleaned before anything is read. */
function parseCreate(input: TenantPlaceCreate): Pick<TenantPlaceDraft, 'kind' | 'name' | 'address' | 'code'> {
  if (input === null || typeof input !== 'object') {
    throw new TenantPlaceError('invalid', 'a place to create is required');
  }
  if (!KIND_SET.has(input.kind)) {
    throw new TenantPlaceError('invalid', `unknown kind ${JSON.stringify(input.kind)}`, { field: 'kind' });
  }
  return {
    kind: input.kind,
    name: requireText(input.name, 'name'),
    address: requireText(input.address, 'address'),
    code: normalCode(input.code),
  };
}

/** Refuse a created row whose path, parent or kind is not the one planned. */
function assertCreatedAsPlanned(place: TenantPlace, draft: TenantPlaceDraft): void {
  const expected = draft.parentPath === null ? rootPath(place.id) : childPath(draft.parentPath, place.id);
  if (place.path !== expected || place.parentId !== draft.parentId || place.kind !== draft.kind) {
    throw new TenantTreeError('corrupt-path', `the created place "${place.id}" disagrees with its plan`);
  }
}

async function createPlace<Tx>(ctx: PlacesContext<Tx>, input: TenantPlaceCreate, tx: Tx): Promise<TenantPlace> {
  const fields = parseCreate(input);
  const parent = await readParent(ctx, input.parentId, tx);
  const parentId = parent === null ? null : parent.id;
  assertPlacement(fields.kind, parent);
  await assertCodeFree(ctx, fields.code, parentId, null, tx);
  await assertAddressFree(ctx, fields.address, parentId, null, tx);
  const draft: TenantPlaceDraft = { ...fields, parentId, parentPath: parent === null ? null : parent.path };
  const contact = input.contactEmail === undefined ? {} : { contactEmail: input.contactEmail };
  await ctx.hooks.beforeCreate?.({ draft, ...contact }, tx);
  const check = { code: fields.code, parentId, selfId: null, address: fields.address };
  const place = validatePlace(await writeUnique(ctx, check, tx, () => ctx.port.createPlace(draft, tx)));
  assertCreatedAsPlanned(place, draft);
  await ctx.hooks.afterCreate?.({ place, ...contact }, tx);
  return place;
}

async function movePlace<Tx>(ctx: PlacesContext<Tx>, id: string, parentId: string | null, tx: Tx): Promise<number> {
  const place = await readPlace(ctx, id, tx);
  const parent = await readParent(ctx, parentId, tx);
  const toParentId = parent === null ? null : parent.id;
  assertPlacement(place.kind, parent);
  if (place.parentId === toParentId) return 0; // already there
  if (parent !== null && isWithin(parent.path, place.path)) {
    throw new TenantTreeError('cycle', `"${id}" cannot move under "${parent.id}", which sits below it`);
  }
  await assertCodeFree(ctx, place.code, toParentId, place.id, tx);
  await assertAddressFree(ctx, place.address, toParentId, place.id, tx);
  const event = { place, fromParentId: place.parentId, toParentId };
  await ctx.hooks.beforeMove?.(event, tx);
  const check = { code: place.code, parentId: toParentId, selfId: place.id, address: place.address };
  const rows = await writeUnique(ctx, check, tx, () => ctx.tree.move(id, toParentId, tx));
  const moved = await readPlace(ctx, id, tx);
  await ctx.hooks.afterMove?.({ ...event, place: moved, rows }, tx);
  return rows;
}

/** The group and every place below it, shallowest first; a unit anywhere below refuses the delete. */
async function groupToDelete<Tx>(
  ctx: PlacesContext<Tx>,
  id: string,
  tx: Tx,
): Promise<{ place: TenantPlace; places: TenantPlace[] }> {
  const place = await readPlace(ctx, id, tx);
  if (place.kind !== 'group') {
    throw new TenantPlaceError('not-a-group', `"${id}" is a ${place.kind}; only a group is deleted here`, {
      field: 'kind',
    });
  }
  const all = (await ctx.port.placesBelow(id, tx)).map(validatePlace);
  const below = all.filter((other) => other.id !== id && isWithin(other.path, place.path)).sort(byDepth);
  const unit = below.find((other) => other.kind !== 'group');
  if (unit !== undefined) {
    throw new TenantPlaceError('has-units', `"${id}" holds "${unit.id}"; move or close it first`);
  }
  return { place, places: [place, ...below] };
}

async function deleteGroup<Tx>(
  ctx: PlacesContext<Tx>,
  id: string,
  tx: Tx,
  options: { confirm?: boolean },
): Promise<string[]> {
  const { place, places } = await groupToDelete(ctx, id, tx);
  const ids = places.map((each) => each.id);
  if (places.length > 1 && options.confirm !== true) {
    throw new TenantPlaceError('confirm-required', `deleting "${id}" also deletes ${places.length - 1} empty group(s)`, {
      ids,
    });
  }
  await ctx.hooks.beforeDelete?.({ place, places }, tx);
  const deleted = await ctx.port.deletePlaces(ids, tx);
  if (deleted !== ids.length) {
    // The host deleted nothing (or not all): a place was added below the group, or one of
    // the planned places went, since the plan was read. Never a success: read again.
    throw new TenantTreeError(
      'moved',
      `the tree changed while "${id}" was being deleted (${deleted} of ${ids.length} rows); read it again`,
    );
  }
  return ids;
}

/** The subtree under `id`, held to its rows and inside `id`'s path, shallowest first. */
async function readBelow<Tx>(ctx: PlacesContext<Tx>, id: string, tx: Tx | undefined): Promise<TenantPlace[]> {
  assertSegment(id);
  const places = (await ctx.port.placesBelow(id, tx)).map(validatePlace);
  const self = places.find((place) => place.id === id);
  if (self === undefined) throw new TenantPlaceError('unknown-place', `no place "${id}"`);
  if (places.some((place) => !isWithin(place.path, self.path))) {
    throw new TenantTreeError('corrupt-path', `the places read for "${id}" left "${self.path}"`);
  }
  return places.sort(byDepth);
}

async function setCode<Tx>(ctx: PlacesContext<Tx>, id: string, code: string | null, tx: Tx): Promise<void> {
  const clean = normalCode(code);
  const place = await readPlace(ctx, id, tx);
  await assertCodeFree(ctx, clean, place.parentId, place.id, tx);
  const check = { code: clean, parentId: place.parentId, selfId: place.id };
  if ((await writeUnique(ctx, check, tx, () => ctx.port.setPlaceCode(id, clean, tx))) === 0) {
    throw new TenantPlaceError('unknown-place', `no place "${id}"`);
  }
}

async function rename<Tx>(ctx: PlacesContext<Tx>, id: string, name: string, tx: Tx): Promise<void> {
  const clean = requireText(name, 'name');
  await readPlace(ctx, id, tx);
  if ((await ctx.port.renamePlace(id, clean, tx)) === 0) {
    throw new TenantPlaceError('unknown-place', `no place "${id}"`);
  }
}

export function createTenantPlaces<Tx = unknown>(
  port: TenantPlacesPort<Tx>,
  options: TenantPlacesOptions<Tx> = {},
): TenantPlaces<Tx> {
  assertPlacesPort(port);
  if (options === null || typeof options !== 'object') {
    throw new TenantConfigError('places.options', 'must be an object, or be left out');
  }
  assertHooks(options.hooks);
  const ctx: PlacesContext<Tx> = { port, hooks: options.hooks ?? {}, tree: createTenantTree(port) };
  return {
    async placeOf(id, tx) {
      assertSegment(id);
      const place = await port.place(id, tx);
      return place === null ? null : validatePlace(place);
    },
    placesBelow: (id, tx) => readBelow(ctx, id, tx),
    create: (input, tx) => createPlace(ctx, input, tx),
    rename: (id, name, tx) => rename(ctx, id, name, tx),
    setCode: (id, code, tx) => setCode(ctx, id, code, tx),
    move: (id, parentId, tx) => movePlace(ctx, id, parentId, tx),
    delete: (id, tx, deleteOptions = {}) => deleteGroup(ctx, id, tx, deleteOptions),
  };
}
