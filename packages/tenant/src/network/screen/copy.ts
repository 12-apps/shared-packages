/**
 * Every word the network screens show, given by the host: the package writes
 * none, in no language, and has no default to fall back to. A host that
 * forgot one fails when it builds the screens, with the key named.
 */
import { TenantConfigError } from '../../validate';

/** The words of a refusal, by what was refused (ADR 0099: refusal text, never the server's English). */
export interface TenantNetworkRefusalCopy {
  /** The caller may not change that place, or it is in another network. */
  readonly forbidden: string;
  /** The place is gone (someone removed it meanwhile). */
  readonly gone: string;
  /** Another place there already has that name's address. */
  readonly nameTaken: string;
  /** Another place there already has that code. */
  readonly codeTaken: string;
  /** It cannot sit there (inside itself, or under something that is not a group). */
  readonly badParent: string;
  /** The place changed meanwhile: reopen and try again. */
  readonly changed: string;
  /** A group with a unit under it cannot be removed. */
  readonly hasUnits: string;
  /** Anything else the server refused. */
  readonly invalid: string;
  /** The server failed with no refusal (a 5xx). */
  readonly failed: string;
  /** No answer came back. */
  readonly lost: string;
}

/** What the host says after each act (shown through its own toast). */
export interface TenantNetworkDoneCopy {
  readonly created: string;
  readonly moved: string;
  readonly deleted: string;
  readonly saved: string;
}

export interface TenantNetworkCopy {
  /** The screen's title. */
  readonly heading: string;
  /** "N units" under the network, a group, and the toolbar. */
  readonly unitCount: (count: number) => string;
  /** The accessible name of a row's open-or-close toggle. */
  readonly toggle: (name: string) => string;
  /** A row's edit action. */
  readonly edit: string;
  /** The accessible name of a row's edit action. */
  readonly editLabel: (name: string) => string;
  /** The toolbar's "new group" action, and that panel's title. */
  readonly newGroup: string;
  readonly loading: string;
  /** The tree could not be read (a 5xx). */
  readonly readFailed: string;
  /** The caller may not read the network (a 403). */
  readonly readForbidden: string;
  readonly retry: string;
  readonly emptyTitle: string;
  readonly emptyBody: string;
  /** The server cut the list: some places are missing from it. */
  readonly truncated: string;
  /** A panel's close action. */
  readonly close: string;
  /** A name field. */
  readonly name: string;
  /** The network's own name field. */
  readonly networkName: string;
  /** An empty name is refused at the field with this. */
  readonly nameRequired: string;
  /** "Where it sits" field. */
  readonly parent: string;
  /** The choice of sitting straight in the network. */
  readonly atNetwork: (networkName: string) => string;
  /** What a group is, in the new-group panel. */
  readonly groupHint: string;
  /** The new-group panel's verb. */
  readonly create: string;
  /** What a move does to who sees the group. */
  readonly moveHint: string;
  /** Why a group with units has no delete. */
  readonly deleteBlocked: string;
  /** The delete action. */
  readonly deleteGroup: string;
  /** The delete confirmation: the act as a question. */
  readonly deleteQuestion: (name: string) => string;
  /** What goes with it (`groups` empty groups inside, 0 for none). */
  readonly deleteBody: (name: string, groups: number) => string;
  /** What cannot be undone, set apart. */
  readonly deleteIrreversible: string;
  /** The verb on the red button. */
  readonly deleteConfirm: string;
  readonly deleteCancel: string;
  readonly save: string;
  readonly refusals: TenantNetworkRefusalCopy;
  readonly done: TenantNetworkDoneCopy;
}

const STRINGS = [
  'heading', 'edit', 'newGroup', 'loading', 'readFailed', 'readForbidden', 'retry', 'emptyTitle', 'emptyBody',
  'truncated', 'close', 'name', 'networkName', 'nameRequired', 'parent', 'groupHint', 'create', 'moveHint',
  'deleteBlocked', 'deleteGroup', 'deleteIrreversible', 'deleteConfirm', 'deleteCancel', 'save',
] as const satisfies readonly (keyof TenantNetworkCopy)[];

const FUNCTIONS = [
  'unitCount', 'toggle', 'editLabel', 'atNetwork', 'deleteQuestion', 'deleteBody',
] as const satisfies readonly (keyof TenantNetworkCopy)[];

const REFUSALS = [
  'forbidden', 'gone', 'nameTaken', 'codeTaken', 'badParent', 'changed', 'hasUnits', 'invalid', 'failed', 'lost',
] as const satisfies readonly (keyof TenantNetworkRefusalCopy)[];

const DONE = ['created', 'moved', 'deleted', 'saved'] as const satisfies readonly (keyof TenantNetworkDoneCopy)[];

type Bag = Record<string, unknown>;

function bag(value: unknown, key: string): Bag {
  if (value === undefined || value === null) throw new TenantConfigError(key, 'is required and missing');
  if (typeof value !== 'object' || Array.isArray(value)) throw new TenantConfigError(key, 'must be an object');
  return value as Bag;
}

function strings(source: Bag, keys: readonly string[], prefix: string): void {
  for (const key of keys) {
    const value = source[key];
    if (typeof value !== 'string' || value.trim() === '') {
      throw new TenantConfigError(`${prefix}.${key}`, 'must be a non-empty string');
    }
  }
}

/** Refuses a copy with a missing or empty word, naming the key. */
export function assertNetworkCopy(value: unknown, prefix: string): asserts value is TenantNetworkCopy {
  const copy = bag(value, prefix);
  strings(copy, STRINGS, prefix);
  for (const key of FUNCTIONS) {
    if (typeof copy[key] !== 'function') throw new TenantConfigError(`${prefix}.${key}`, 'must be a function');
  }
  strings(bag(copy.refusals, `${prefix}.refusals`), REFUSALS, `${prefix}.refusals`);
  strings(bag(copy.done, `${prefix}.done`), DONE, `${prefix}.done`);
}
