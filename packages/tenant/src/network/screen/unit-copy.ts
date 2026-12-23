/**
 * The words of the unit panels (adding a unit and a unit's edit), given
 * by the host with `units`: the package writes none and has no default. A
 * host that forgot one fails when it builds the screens, with the key named.
 * The refusals and the toasts they share with the group panels stay in
 * {@link TenantNetworkCopy}; only the unit's own words are here.
 */
import { TenantConfigError } from '../../validate';

export interface TenantNetworkUnitCopy {
  /** The toolbar's "add a unit" action, and that panel's title. */
  readonly addUnit: string;
  /** The new unit's name field, and its example. */
  readonly unitName: string;
  readonly unitNamePlaceholder: string;
  /** The address field, and the fixed part shown before it (the host's own URL). */
  readonly address: string;
  readonly addressPrefix: string;
  /** Under the address once the server said it is free. */
  readonly addressFree: (address: string) => string;
  /** Under the address when it is in use: here or at the save. */
  readonly addressTaken: (address: string) => string;
  /** An empty address is refused at the field with this. */
  readonly addressRequired: string;
  /** The optional e-mail of who looks after the unit, its example, and its refusal. */
  readonly contact: string;
  readonly contactPlaceholder: string;
  readonly contactInvalid: string;
  /** What a new unit is born with, under the fields. */
  readonly unitHint: string;
  /** The new-unit panel's verb. */
  readonly createUnit: string;
  /** The unit's code field, its example and its hint. */
  readonly code: string;
  readonly codePlaceholder: string;
  readonly codeHint: string;
  /** What a move does to who sees the unit. */
  readonly unitMoveHint: string;
  /** A move refused because a unit where it would go already has its address (E-J3). */
  readonly moveAddressTaken: string;
  /** The toast after a unit is created. */
  readonly unitCreated: string;
}

const STRINGS = [
  'addUnit', 'unitName', 'unitNamePlaceholder', 'address', 'addressPrefix', 'addressRequired', 'contact',
  'contactPlaceholder', 'contactInvalid', 'unitHint', 'createUnit', 'code', 'codePlaceholder', 'codeHint',
  'unitMoveHint', 'moveAddressTaken', 'unitCreated',
] as const satisfies readonly (keyof TenantNetworkUnitCopy)[];

const FUNCTIONS = ['addressFree', 'addressTaken'] as const satisfies readonly (keyof TenantNetworkUnitCopy)[];

/** Refuses a unit copy with a missing or empty word, naming the key. */
export function assertUnitCopy(value: unknown, prefix: string): asserts value is TenantNetworkUnitCopy {
  if (value === undefined || value === null) throw new TenantConfigError(prefix, 'is required and missing');
  if (typeof value !== 'object' || Array.isArray(value)) throw new TenantConfigError(prefix, 'must be an object');
  const copy = value as Record<string, unknown>;
  for (const key of STRINGS) {
    const word = copy[key];
    if (typeof word !== 'string' || word.trim() === '') {
      throw new TenantConfigError(`${prefix}.${key}`, 'must be a non-empty string');
    }
  }
  for (const key of FUNCTIONS) {
    if (typeof copy[key] !== 'function') throw new TenantConfigError(`${prefix}.${key}`, 'must be a function');
  }
}
