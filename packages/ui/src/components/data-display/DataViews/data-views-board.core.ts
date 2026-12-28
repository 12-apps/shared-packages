/**
 * The board's pure half, shared by the web board (`DataViewsBoard.tsx`) and the
 * native one (`DataViewsBoard.native.tsx`): the config types, the placement of
 * the page's rows into columns, the per-column sum and the column width. No
 * React, no MUI, no DOM — one implementation for both renderers.
 */

/** The key of the catch-all column (see {@link groupRows}). */
export const BOARD_EXTRA_KEY = "__extra__";

/**
 * One column of the board — a single value of the grouping field, with the label
 * to print above it.
 *
 * `tone` is an opaque palette hint (e.g. `"success"`, `"error"`) the host picks
 * from its own state machine; the board only uses it to colour the column's
 * header accent, so an unknown tone degrades to the default rather than throwing.
 */
export interface BoardGroup {
  value: string;
  label: string;
  tone?: string;
}

/**
 * The BOARD layout's configuration: the same page the table rendered, laid out
 * as columns of the entity's own card.
 *
 * The board earns its place when a page's buckets are STATES IN A STATE MACHINE
 * rather than arbitrary groupings — payments are exactly that shape. Derive
 * `groups` and the table's `scopes` from ONE state-machine definition: two
 * hand-maintained lists of the same states will drift, and the drift shows up as
 * a column the tabs do not have.
 */
export interface BoardConfig<T extends Record<string, unknown>> {
  /** The row field whose value places a card in a column. */
  groupBy: keyof T & string;
  /** The columns, in DELIBERATE reading order — the board renders this order. */
  groups: BoardGroup[];
  /** Optional numeric row field summed per column (e.g. the amount in cents). */
  sumBy?: keyof T & string;
  /**
   * Formats a column's total. The PAGE's own formatter, so the board prints
   * money in the store's currency instead of inventing a second convention.
   * Omitted ⇒ the raw sum.
   */
  formatSum?: (total: number) => string;
  /** Header for the column collecting rows in states the front end does not declare. */
  extraLabel?: string;
}

/** The default header for the catch-all column (see {@link groupRows}). */
export const DEFAULT_EXTRA_LABEL = "Sem etapa";

/** One resolved column: a declared group (or the catch-all) plus its loaded rows. */
export interface ResolvedColumn<T> {
  key: string;
  label: string;
  tone?: string;
  rows: T[];
}

/** Read the grouping value off a row as a string (`null`/`undefined` ⇒ ""). */
function groupValueOf<T extends Record<string, unknown>>(row: T, groupBy: string): string {
  const value = row[groupBy];
  return value === null || value === undefined ? "" : String(value);
}

/**
 * Place every loaded row into a column, in the DECLARED order, and collect the
 * leftovers into one extra column at the end.
 *
 * Nothing is ever dropped, and that is the point: a state added to the back end
 * before the front end knows about it must not make rows disappear. On a
 * payments board, a silently dropped row is money nobody can see. The extra
 * column only exists when something landed in it — once every row is placed it
 * is gone, so the common case shows exactly the declared columns.
 *
 * A declared group with no rows KEEPS its position: the order is a reading
 * order chosen by the host, not a ranking derived from the data.
 */
export function groupRows<T extends Record<string, unknown>>(
  rows: T[],
  board: BoardConfig<T>,
): ResolvedColumn<T>[] {
  const declared = new Map<string, T[]>(board.groups.map((group) => [group.value, []]));
  const extra: T[] = [];
  for (const row of rows) {
    const bucket = declared.get(groupValueOf(row, board.groupBy));
    if (bucket) bucket.push(row);
    else extra.push(row);
  }
  const columns: ResolvedColumn<T>[] = board.groups.map((group) => ({
    key: group.value,
    label: group.label,
    tone: group.tone,
    rows: declared.get(group.value) ?? [],
  }));
  if (extra.length > 0) {
    columns.push({ key: BOARD_EXTRA_KEY, label: board.extraLabel ?? DEFAULT_EXTRA_LABEL, rows: extra });
  }
  return columns;
}

/** A column's total over the rows ON THIS PAGE, or null when nothing is summed. */
export function sumOf<T extends Record<string, unknown>>(rows: T[], sumBy: string | undefined): number | null {
  if (!sumBy) return null;
  return rows.reduce((total, row) => {
    const value = row[sumBy];
    return typeof value === "number" && Number.isFinite(value) ? total + value : total;
  }, 0);
}

/**
 * The board's column width, in design px: 240 at scale 1, which the zoom slider
 * multiplies, and never narrower than 220 however far the zoom is wound down
 * (touch targets).
 */
export const boardColumnWidth = (cardScale: number): number => Math.max(220, Math.round(240 * cardScale));
