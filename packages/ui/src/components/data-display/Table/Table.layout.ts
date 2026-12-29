import type { ColumnConfig } from './Table.base';
import { TABLE_COLUMN_MIN_WIDTH } from './Table.metrics';

/**
 * Column widths for a renderer that has no table layout of its own (native
 * has no `<table>`): every header cell and every body cell of a column is
 * drawn at the one width this returns, so the columns line up.
 *
 * - a numeric `width` is design px, scaled by `factor`, and fixed;
 * - a `'Npx'` string is the same number of design px;
 * - a `'N%'` string is that share of `available` less `leading`;
 * - every other column shares what is left equally, never below its
 *   `minWidth` (or `TABLE_COLUMN_MIN_WIDTH`), scaled by `factor`.
 *
 * When the columns need more than `available`, `scrolls` is true and the
 * renderer lets the table scroll sideways rather than squeeze a column.
 */
export interface TableColumnLayout {
  widths: number[];
  total: number;
  scrolls: boolean;
}

const PX = /^(\d+(?:\.\d+)?)px$/;
const PERCENT = /^(\d+(?:\.\d+)?)%$/;

const fixedWidth = (width: ColumnConfig['width'], factor: number, available: number) => {
  if (typeof width === 'number') return width * factor;
  if (typeof width !== 'string') return undefined;
  const trimmed = width.trim();
  const px = PX.exec(trimmed);
  if (px) return Number(px[1]) * factor;
  const percent = PERCENT.exec(trimmed);
  if (percent) return (Number(percent[1]) / 100) * available;
  return undefined;
};

/** Whether `layoutColumns` holds a column at a width of its own (a number, `'Npx'` or `'N%'`) rather than a share. */
export const isFixedWidth = (width: ColumnConfig['width']): boolean => fixedWidth(width, 1, 0) !== undefined;

export const layoutColumns = (
  columns: readonly Pick<ColumnConfig, 'width' | 'minWidth'>[],
  available: number,
  factor = 1,
  leading = 0,
): TableColumnLayout => {
  // A percent is a share of the room the columns have, after the checkbox column.
  const room = Math.max(0, available - leading);
  const fixed = columns.map(column => fixedWidth(column.width, factor, room));
  const floor = (index: number) => (columns[index]?.minWidth ?? TABLE_COLUMN_MIN_WIDTH) * factor;
  // A fixed column raised to its `minWidth` takes that width out of what the others share (FUT-8543).
  const held = fixed.map((width, index) =>
    width === undefined ? undefined : Math.max(width, columns[index]?.minWidth ? floor(index) : 0),
  );
  const used = leading + held.reduce<number>((sum, width) => sum + (width ?? 0), 0);
  const flexible = held.filter(width => width === undefined).length;
  const share = flexible ? Math.max(0, available - used) / flexible : 0;
  const widths = held.map((width, index) => width ?? Math.max(share, floor(index)));
  const total = leading + widths.reduce((sum, width) => sum + width, 0);
  return { widths, total, scrolls: total > available + 0.5 };
};

/**
 * The layout with its first column, which stays in sight, held to half of
 * `available`, or to the room the others leave when that is more. Its text
 * wraps, so the others always have room to scroll in. A table that fits, or
 * was not measured yet, is left as it is.
 */
export const holdFirstColumn = (layout: TableColumnLayout, available: number): TableColumnLayout => {
  const [first, ...others] = layout.widths;
  if (first === undefined || available <= 0 || !layout.scrolls) return layout;
  const width = Math.min(first, Math.max(available / 2, available - (layout.total - first)));
  const total = layout.total - first + width;
  return { widths: [width, ...others], total, scrolls: total > available + 0.5 };
};
