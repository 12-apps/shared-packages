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
import type {
  TenantPlace,
  TenantPlaceDraft,
  TenantPlaceKind,
  TenantPlacesPort,
} from '../port';
import { TENANT_PLACES_PORT_METHODS, TENANT_TREE_PORT_METHODS } from '../port';
import { createTenantTree } from '../tree';
import { TenantTreeError, assertSegment, childPath, depthOf, isWithin, rootPath, validateNode } from '../tree/path';
import { TenantConfigError } from '../validate';

/** Why a place act was refused. */
export type TenantPlaceErrorCode =
  /** No place has the id (or it vanished between the read and the write). */
  | 'unknown-place'
  /** A field's value is not acceptable (empty name, empty address, a code that is not a string). */
  | 'invalid'
  /** A sibling already has this code, whatever the capitals. */
  | 'code-taken'
  /** The address is taken in the host's scope. */
  | 'address-taken'
  /** The kind cannot sit there: a network below anything, a place below a unit, a group or unit as a root. */
  | 'kind'
  /** Only a group is deleted through the network. */
  | 'not-a-group'
  /** A unit sits somewhere below the group: it is never deleted with it. */
  | 'has-units'
  /** The group holds other (empty) groups: deleting them all is a dangerous act, asked first. */
  | 'confirm-required';

/**
 * Thrown when a place act is refused; nothing was written. `field` names the
 * input that refused it (`code`, `address`, `name`, `parentId`, `kind`) when
 * one did, so a screen marks that field.
 */
export class TenantPlaceError extends Error {
  readonly code: TenantPlaceErrorCode;
  readonly field: string | undefined;
  /** On `confirm-required`: every place the delete would remove, the group first. */
  readonly ids: readonly string[] | undefined;

  constructor(code: TenantPlaceErrorCode, message: string, options: { field?: string; ids?: readonly string[] } = {}) {
    super(`@12-apps/tenant: ${message}`);
    this.name = 'TenantPlaceError';
    this.code = code;
    this.field = options.field;
    this.ids = options.ids;
  }
}

/** What a create asks for. `contactEmail` is handed to the after-create hook only; the package sends nothing. */
export interface TenantPlaceCreate {
  kind: TenantPlaceKind;
  parentId: string | null;
  name: string;
  address: string;
  code?: string | null;
  contactEmail?: string;
}

/** The host's hooks, each called inside the act's transaction; a throw undoes the act. */
export interface TenantPlaceHooks<Tx = unknown> {
  beforeCreate?(event: { draft: TenantPlaceDraft; contactEmail?: string }, tx: Tx): Promise<void> | void;
  afterCreate?(event: { place: TenantPlace; contactEmail?: string }, tx: Tx): Promise<void> | void;
  beforeMove?(event: { place: TenantPlace; fromParentId: string | null; toParentId: string | null }, tx: Tx): Promise<void> | void;
  /** `place` is the moved place as it is AFTER the move: audit the move on it. */
  afterMove?(
    event: { place: TenantPlace; fromParentId: string | null; toParentId: string | null; rows: number },
    tx: Tx,
  ): Promise<void> | void;
  /** `places`: every place the delete removes, the group first. */
  beforeDelete?(event: { place: TenantPlace; places: readonly TenantPlace[] }, tx: Tx): Promise<void> | void;
}

export const TENANT_PLACE_HOOKS = [
  'beforeCreate',
  'afterCreate',
  'beforeMove',
  'afterMove',
  'beforeDelete',
] as const satisfies readonly (keyof TenantPlaceHooks)[];

export interface TenantPlacesOptions<Tx = unknown> {
  hooks?: TenantPlaceHooks<Tx>;
}

export interface TenantPlaces<Tx = unknown> {
  /** One place, validated, or null. One port call. */
  placeOf(id: string, tx?: Tx): Promise<TenantPlace | null>;
  /** The place and everything below it, shallowest first, validated. One port call; refuses an unknown id. */
  placesBelow(id: string, tx?: Tx): Promise<TenantPlace[]>;
  /** Create a place; answers it as the host wrote it. */
  create(input: TenantPlaceCreate, tx: Tx): Promise<TenantPlace>;
  rename(id: string, name: string, tx: Tx): Promise<void>;
  /** Set the code; null (or an empty string) clears it. */
  setCode(id: string, code: string | null, tx: Tx): Promise<void>;
  /** Move the place, everything below it moving with it; answers the rows the host rewrote (0: already there). */
  move(id: string, parentId: string | null, tx: Tx): Promise<number>;
  /**
   * Delete a group. Refused with a unit anywhere below. A group holding other
   * (empty) groups is refused with `confirm-required` (its `ids` name them)
   * unless `confirm` is true: then all of them go in ONE port call. Answers
   * the ids deleted, the group first.
   */
  delete(id: string, tx: Tx, options?: { confirm?: boolean }): Promise<string[]>;
}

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

export function createTenantPlaces<Tx = unknown>(
  port: TenantPlacesPort<Tx>,
  options: TenantPlacesOptions<Tx> = {},
): TenantPlaces<Tx> {
  assertPlacesPort(port);
  if (options === null || typeof options !== 'object') {
    throw new TenantConfigError('places.options', 'must be an object, or be left out');
  }
  assertHooks(options.hooks);
  const hooks: TenantPlaceHooks<Tx> = options.hooks ?? {};
  const tree = createTenantTree(port);

  async function read(id: string, tx: Tx | undefined, field?: string): Promise<TenantPlace> {
    assertSegment(id);
    const place = await port.place(id, tx);
    if (place === null) {
      throw new TenantPlaceError('unknown-place', `no place "${id}"`, field === undefined ? {} : { field });
    }
    return validatePlace(place);
  }

  /** Refuse `code` when a child of `parentId` other than `selfId` has it, whatever the capitals. */
  async function assertCodeFree(code: string | null, parentId: string | null, selfId: string | null, tx: Tx) {
    if (code === null || parentId === null) return; // roots share no parent
    const siblings = await port.placeChildren(parentId, tx);
    const clash = siblings.find((sibling) => sibling.id !== selfId && sibling.code !== null && sameCode(sibling.code, code));
    if (clash !== undefined) {
      throw new TenantPlaceError('code-taken', `the code "${code}" is already used by "${clash.id}" here`, {
        field: 'code',
      });
    }
  }

  async function assertAddressFree(address: string, parentId: string | null, exceptId: string | null, tx: Tx) {
    const at = exceptId === null ? { parentId } : { parentId, exceptId };
    if (await port.addressTaken(address, at, tx)) {
      throw new TenantPlaceError('address-taken', `the address "${address}" is taken`, { field: 'address' });
    }
  }

  return {
    async placeOf(id, tx) {
      assertSegment(id);
      const place = await port.place(id, tx);
      return place === null ? null : validatePlace(place);
    },

    async placesBelow(id, tx) {
      assertSegment(id);
      const places = (await port.placesBelow(id, tx)).map(validatePlace);
      const self = places.find((place) => place.id === id);
      if (self === undefined) throw new TenantPlaceError('unknown-place', `no place "${id}"`);
      if (places.some((place) => !isWithin(place.path, self.path))) {
        throw new TenantTreeError('corrupt-path', `the places read for "${id}" left "${self.path}"`);
      }
      return places.sort(byDepth);
    },

    async create(input, tx) {
      if (input === null || typeof input !== 'object') {
        throw new TenantPlaceError('invalid', 'a place to create is required');
      }
      if (!KIND_SET.has(input.kind)) {
        throw new TenantPlaceError('invalid', `unknown kind ${JSON.stringify(input.kind)}`, { field: 'kind' });
      }
      const name = requireText(input.name, 'name');
      const address = requireText(input.address, 'address');
      const code = normalCode(input.code);
      const parent = input.parentId === null || input.parentId === undefined
        ? null
        : await read(input.parentId, tx, 'parentId');
      assertPlacement(input.kind, parent);
      await assertCodeFree(code, parent?.id ?? null, null, tx);
      await assertAddressFree(address, parent?.id ?? null, null, tx);
      const draft: TenantPlaceDraft = {
        kind: input.kind,
        parentId: parent?.id ?? null,
        parentPath: parent?.path ?? null,
        name,
        address,
        code,
      };
      const contact = input.contactEmail === undefined ? {} : { contactEmail: input.contactEmail };
      await hooks.beforeCreate?.({ draft, ...contact }, tx);
      const place = validatePlace(await port.createPlace(draft, tx));
      const expected = parent === null ? rootPath(place.id) : childPath(parent.path, place.id);
      if (place.path !== expected || place.parentId !== draft.parentId || place.kind !== draft.kind) {
        throw new TenantTreeError('corrupt-path', `the created place "${place.id}" disagrees with its plan`);
      }
      await hooks.afterCreate?.({ place, ...contact }, tx);
      return place;
    },

    async rename(id, name, tx) {
      const clean = requireText(name, 'name');
      await read(id, tx);
      if ((await port.renamePlace(id, clean, tx)) === 0) {
        throw new TenantPlaceError('unknown-place', `no place "${id}"`);
      }
    },

    async setCode(id, code, tx) {
      const clean = normalCode(code);
      const place = await read(id, tx);
      await assertCodeFree(clean, place.parentId, place.id, tx);
      if ((await port.setPlaceCode(id, clean, tx)) === 0) {
        throw new TenantPlaceError('unknown-place', `no place "${id}"`);
      }
    },

    async move(id, parentId, tx) {
      const place = await read(id, tx);
      const parent = parentId === null ? null : await read(parentId, tx, 'parentId');
      assertPlacement(place.kind, parent);
      if (place.parentId === (parent?.id ?? null)) return 0; // already there
      if (parent !== null && isWithin(parent.path, place.path)) {
        throw new TenantTreeError('cycle', `"${id}" cannot move under "${parent.id}", which sits below it`);
      }
      await assertCodeFree(place.code, parent?.id ?? null, place.id, tx);
      await assertAddressFree(place.address, parent?.id ?? null, place.id, tx);
      const event = { place, fromParentId: place.parentId, toParentId: parent?.id ?? null };
      await hooks.beforeMove?.(event, tx);
      const rows = await tree.move(id, event.toParentId, tx);
      const moved = await read(id, tx);
      await hooks.afterMove?.({ ...event, place: moved, rows }, tx);
      return rows;
    },

    async delete(id, tx, deleteOptions = {}) {
      const place = await read(id, tx);
      if (place.kind !== 'group') {
        throw new TenantPlaceError('not-a-group', `"${id}" is a ${place.kind}; only a group is deleted here`, {
          field: 'kind',
        });
      }
      const all = (await port.placesBelow(id, tx)).map(validatePlace);
      const below = all.filter((other) => other.id !== id && isWithin(other.path, place.path)).sort(byDepth);
      const unit = below.find((other) => other.kind !== 'group');
      if (unit !== undefined) {
        throw new TenantPlaceError('has-units', `"${id}" holds "${unit.id}"; move or close it first`);
      }
      const places = [place, ...below];
      const ids = places.map((each) => each.id);
      if (below.length > 0 && deleteOptions.confirm !== true) {
        throw new TenantPlaceError('confirm-required', `deleting "${id}" also deletes ${below.length} empty group(s)`, {
          ids,
        });
      }
      await hooks.beforeDelete?.({ place, places }, tx);
      const deleted = await port.deletePlaces(ids, tx);
      if (deleted !== ids.length) {
        throw new TenantTreeError('moved', `the tree changed while "${id}" was being deleted; ${deleted} of ${ids.length} rows`);
      }
      return ids;
    },
  };
}
