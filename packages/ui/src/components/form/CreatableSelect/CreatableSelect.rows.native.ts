import type { CreatableSelectOption } from './CreatableSelect.base';
import { CREATE_PREFIX, newLabelFrom } from './CreatableSelect.helpers';

/** One row the list offers: an option of the caller's, or the one that creates `creates`. */
export interface OfferedRow {
  key: string;
  label: string;
  depth: number;
  option?: CreatableSelectOption;
  creates?: string;
}

/** As MUI's filter compares: neither case nor accents. */
const plain = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** The options whose label holds the typed text, then the create row when there is one to offer. */
export function offeredRows(
  options: ReadonlyArray<CreatableSelectOption>,
  typed: string,
  createOptionLabel: ((name: string) => string) | undefined,
): OfferedRow[] {
  // Trimmed: a phone's keyboard ends each word it suggests with a space.
  const query = plain(typed.trim());
  const rows: OfferedRow[] = options
    .filter((option) => plain(option.label).includes(query))
    .map((option) => ({ key: option.value, label: option.label, depth: option.depth ?? 0, option }));
  const name = createOptionLabel === undefined ? null : newLabelFrom(typed, options);
  if (name !== null && createOptionLabel !== undefined) {
    rows.push({ key: `${CREATE_PREFIX}${name}`, label: createOptionLabel(name), depth: 0, creates: name });
  }
  return rows;
}

const PAGE_ROWS = 5;

/** Where a key takes the cursor among `count` rows, or `null` for a key that does not move it. */
export function rowAfter(key: string, from: number, count: number): number | null {
  switch (key) {
    case 'ArrowDown':
      return from + 1 < count ? from + 1 : 0;
    case 'ArrowUp':
      return from > 0 ? from - 1 : count - 1;
    case 'PageDown':
      return Math.min(from + PAGE_ROWS, count - 1);
    case 'PageUp':
      return Math.max(from - PAGE_ROWS, 0);
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}

/** The keys that open a closed list. Home and End stay the caret's until it is open. */
export const opensList = (key: string): boolean => /^(Arrow(Down|Up)|Page(Down|Up))$/.test(key);
