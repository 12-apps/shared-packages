/**
 * The network places' public shapes: the refusal, the create input, the
 * host's hooks and the `TenantPlaces` the package hands back. The rules that
 * use them are in `places.ts`.
 */
import type { TenantPlace, TenantPlaceDraft, TenantPlaceKind } from '../port';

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
  /** The kind cannot sit there: a network below anything, a group below a unit, anything below a root unit, a group or unit as a root. */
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
