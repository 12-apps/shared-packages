import { belowApplies, NO_CONTAINER, type ContainerWidths } from '../../layout/Box/box-below';
import { layoutColumns, type TableColumnLayout } from '../Table/Table.layout';

import type { GridColumn } from './DataGrid.types';

const PX = /^(\d+(?:\.\d+)?)px$/;

/**
 * A column's `width` in the words `layoutColumns` reads. A number of 1 or less
 * (not 0) is a fraction of the grid, as the web's `sx` has always read it, so
 * it becomes that percent; anything else is passed on as given.
 */
export const gridColumnWidth = (width: number | string | undefined): number | string | undefined =>
  typeof width === 'number' && width > 0 && width <= 1 ? `${width * 100}%` : width;

/** A `minWidth` or `maxWidth` in design px, when it is one (`120`, `'120px'`); a percent or a fraction is not. */
export const gridColumnPx = (value: number | string | undefined): number | undefined => {
  if (typeof value === 'number') return value > 1 ? value : undefined;
  if (typeof value !== 'string') return undefined;
  const px = PX.exec(value.trim());
  return px ? Number(px[1]) : undefined;
};

/** The `width` a column has now: its `widthFrom` size where that line is met, its own `width` below it. */
export const widthNow = <T>({ width, widthFrom }: GridColumn<T>, containers: ContainerWidths): GridColumn<T>['width'] =>
  widthFrom && belowApplies({ from: widthFrom.from, container: widthFrom.container }, containers) ? widthFrom.size : width;

/**
 * The grid's column widths, through the native Table's own `layoutColumns`
 * (one width per column, so the header and every row line up), then each held
 * to its `maxWidth` when that is design px. `fitted` is each column's floor
 * raised to fit its whole values (`fitGridColumns`, FUT-8673): it takes the
 * place of the column's `minWidth`, and wins over its `maxWidth`, since a
 * narrower amount column would cut a digit. `containers` are the measured
 * containers a column's `widthFrom` reads.
 */
export const layoutGridColumns = <T>(
  columns: readonly GridColumn<T>[],
  available: number,
  factor: number,
  leading: number,
  fitted: readonly (number | undefined)[] = [],
  containers: ContainerWidths = NO_CONTAINER,
): TableColumnLayout => {
  const laid = layoutColumns(
    columns.map((column, at) => ({
      width: gridColumnWidth(widthNow(column, containers)),
      minWidth: fitted[at] ?? gridColumnPx(column.minWidth),
    })),
    available,
    factor,
    leading,
  );
  const widths = laid.widths.map((width, at) => {
    const max = gridColumnPx(columns[at]?.maxWidth);
    return max === undefined ? width : Math.min(width, Math.max(max, fitted[at] ?? 0) * factor);
  });
  const total = leading + widths.reduce((sum, width) => sum + width, 0);
  return { widths, total, scrolls: total > available + 0.5 };
};
