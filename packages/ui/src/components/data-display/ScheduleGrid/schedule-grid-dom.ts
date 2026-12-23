/**
 * WHAT THE GRID READS FROM A BROWSER, typed without the DOM lib: react-native-web
 * draws the same elements with the same `data-sg-*`, so the web grid and the
 * native one share their mouse and their keyboard. On a device nothing here is
 * an element, and every reader answers with nothing.
 */
export interface GridElement {
  readonly dataset: Readonly<Record<string, string | undefined>>;
  closest: (selector: string) => GridElement | null;
  contains: (node: unknown) => boolean;
  querySelectorAll: (selector: string) => ArrayLike<GridElement>;
  focus: (options?: { preventScroll?: boolean }) => void;
}

/** `value` as an element, or nothing: an event's target may be a document or a device's own view. */
export function gridElement(value: unknown): GridElement | null {
  const like = value as Partial<GridElement> | null | undefined;
  return typeof like?.closest === 'function' ? (like as GridElement) : null;
}

/** Every focusable part of the grid (empty cells' buttons and blocks). */
export function focusables(root: unknown): GridElement[] {
  return Array.from(gridElement(root)?.querySelectorAll('[data-sg-focus]') ?? []);
}

/** The cell under a pointer event, from the `data-sg-*` attributes of the cell element. */
export function cellUnder(target: unknown, root: unknown): { rowId: string; day: number } | null {
  const cell = gridElement(target)?.closest('[data-sg-cell]');
  if (!cell || !gridElement(root)?.contains(cell)) return null;
  const rowId = cell.dataset.sgRow;
  const day = Number(cell.dataset.sgDay);
  return rowId !== undefined && Number.isInteger(day) ? { rowId, day } : null;
}

/** The empty day's "+" an event landed on, if any. */
export function plusOf(target: unknown): { row: string; day: number } | null {
  const plus = gridElement(target)?.closest('button[data-sg-focus]');
  const row = plus?.dataset.sgRow;
  return plus && plus.dataset.sgBlock === undefined && row !== undefined ? { row, day: Number(plus.dataset.sgDay) } : null;
}
