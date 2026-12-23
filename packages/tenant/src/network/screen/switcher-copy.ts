/**
 * The switcher's own words, given by the host like every other word of the
 * network screens: no default, in no language. The counts, the toggle's name,
 * the read's states and "close" are the network copy's, said once.
 */
import { TenantConfigError } from '../../validate';

export interface TenantNetworkSwitcherCopy {
  /** The switcher's title. */
  readonly title: string;
  /** The trigger's accessible name, from the name it shows (that name first). */
  readonly open: (currentName: string) => string;
  /** The search field's label. */
  readonly search: string;
  /** The search found nothing. */
  readonly nothingFound: string;
  /** The section of the places opened last. */
  readonly recent: string;
  /** The section of the network's tree. */
  readonly network: string;
  /** The section of the places outside any network. */
  readonly outside: string;
  /** The add action, shown only when the host gives `onAdd`. */
  readonly add: string;
  /** A row's accessible name: going to that place. */
  readonly choose: (name: string) => string;
}

const STRINGS = ['title', 'search', 'nothingFound', 'recent', 'network', 'outside', 'add'] as const satisfies readonly (keyof TenantNetworkSwitcherCopy)[];
const FUNCTIONS = ['open', 'choose'] as const satisfies readonly (keyof TenantNetworkSwitcherCopy)[];

/** Refuses a switcher copy with a missing or empty word, naming the key. */
function assertSwitcherCopy(value: unknown, prefix: string): asserts value is TenantNetworkSwitcherCopy {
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

/** The `switcher` half of the network config: an object with its words. */
export function assertSwitcherConfig(value: unknown): void {
  if (value === null || typeof value !== 'object') throw new TenantConfigError('network.switcher', 'must be an object');
  assertSwitcherCopy((value as Record<string, unknown>).copy, 'network.switcher.copy');
}
