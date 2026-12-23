/**
 * The words of the store panels ("Adicionar loja" and a store's edit), given
 * by the host with `stores`: the package writes none and has no default. A
 * host that forgot one fails when it builds the screens, with the key named.
 * The refusals and the toasts they share with the group panels stay in
 * {@link TenantNetworkCopy}; only the store's own words are here.
 */
import { TenantConfigError } from '../../validate';

export interface TenantNetworkStoreCopy {
  /** The toolbar's "add a store" action, and that panel's title. */
  readonly addStore: string;
  /** The new store's name field, and its example. */
  readonly storeName: string;
  readonly storeNamePlaceholder: string;
  /** The address field, and the fixed part shown before it (the host's own URL). */
  readonly address: string;
  readonly addressPrefix: string;
  /** Under the address once the server said it is free. */
  readonly addressFree: (address: string) => string;
  /** Under the address when it is in use: here or at the save. */
  readonly addressTaken: (address: string) => string;
  /** An empty address is refused at the field with this. */
  readonly addressRequired: string;
  /** The optional e-mail of who looks after the store, its example, and its refusal. */
  readonly contact: string;
  readonly contactPlaceholder: string;
  readonly contactInvalid: string;
  /** What a new store is born with, under the fields. */
  readonly storeHint: string;
  /** The new-store panel's verb. */
  readonly createStore: string;
  /** The store's code field, its example and its hint. */
  readonly code: string;
  readonly codePlaceholder: string;
  readonly codeHint: string;
  /** What a move does to who sees the store. */
  readonly storeMoveHint: string;
  /** A move refused because a store where it would go already has its address (E-J3). */
  readonly moveAddressTaken: string;
  /** The toast after a store is created. */
  readonly storeCreated: string;
}

const STRINGS = [
  'addStore', 'storeName', 'storeNamePlaceholder', 'address', 'addressPrefix', 'addressRequired', 'contact',
  'contactPlaceholder', 'contactInvalid', 'storeHint', 'createStore', 'code', 'codePlaceholder', 'codeHint',
  'storeMoveHint', 'moveAddressTaken', 'storeCreated',
] as const satisfies readonly (keyof TenantNetworkStoreCopy)[];

const FUNCTIONS = ['addressFree', 'addressTaken'] as const satisfies readonly (keyof TenantNetworkStoreCopy)[];

/** Refuses a store copy with a missing or empty word, naming the key. */
export function assertStoreCopy(value: unknown, prefix: string): asserts value is TenantNetworkStoreCopy {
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
