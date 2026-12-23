/**
 * Every word the overview frame shows, given by the host (no default): the
 * package names nothing of the host's business, so even "the units" column
 * header and the "more" line come from it.
 */
import { TenantConfigError } from '../../validate';

export interface TenantOverviewCopy {
  /** The heading at a top (a network, or the group a grant starts at). */
  readonly title: string;
  /** The accessible name of the path to an open group. */
  readonly pathLabel: string;
  /** The first column's header at a top; at a group it is the group's name. */
  readonly placesColumn: string;
  /** Beside a group's name: how many units sit anywhere under it. */
  unitCount(count: number): string;
  /** The accessible name of a group's open/close toggle. */
  toggle(name: string): string;
  /** A unit's cell when the host gave no number for that figure. */
  readonly noFigure: string;
  /** The heading of the notices list. */
  readonly attentionHeading: string;
  /** The notices list with nothing in it. */
  readonly nothingPending: string;
  /** Each notice's action. */
  readonly see: string;
  /** Its accessible name: the notice and the unit it is about. */
  seeLabel(notice: string, unit: string): string;
  /** Reveals the rest of the units with notices, in place. */
  more(count: number): string;
  readonly loading: string;
  readonly failed: string;
  readonly retry: string;
  /** The open place with no unit under it yet. */
  readonly emptyTitle: string;
  readonly emptyBody: string;
}

const STRINGS = [
  'title',
  'pathLabel',
  'placesColumn',
  'noFigure',
  'attentionHeading',
  'nothingPending',
  'see',
  'loading',
  'failed',
  'retry',
  'emptyTitle',
  'emptyBody',
] as const satisfies readonly (keyof TenantOverviewCopy)[];

const FUNCTIONS = ['unitCount', 'toggle', 'seeLabel', 'more'] as const satisfies readonly (keyof TenantOverviewCopy)[];

/** Refuses a copy with a missing or empty word, naming the key. */
export function assertOverviewCopy(value: unknown, prefix: string): asserts value is TenantOverviewCopy {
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
