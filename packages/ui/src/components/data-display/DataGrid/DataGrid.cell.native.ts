/**
 * The native grid's cell sizing, on the native Table's shared cell module
 * (FUT-8673): an amount column fitted to its values (a number or currency
 * column, or a column of numbers, is at least as wide as its widest
 * unbreakable value at the reader's font scale, so the cell's clip never cuts
 * a digit), a column's own `minChars`, and a fixed row's lines and font-scale cap.
 */
import type React from 'react';

import { plainText } from '../../../platform/text-children';
import type { UiTheme } from '../../../tokens/theme';
import { NO_CONTAINER, type ContainerWidths } from '../../layout/Box/box-below';
import type { TableDensity } from '../Table/Table.base';
import { TABLE_DENSITY_METRICS } from '../Table/Table.metrics';
import {
  fitColumns,
  fontScaleCap,
  linesThatFit,
  textRoom,
  type CellReader,
  type FitColumn,
} from '../Table/TableCell.native';
import { cellTextStyle } from '../Table/TableParts.native';

import { gridColumnPx, gridColumnWidth, widthNow } from './DataGrid.layout';
import { GRID_CELL_PADDING } from './DataGrid.metrics';
import { cellValue } from './DataGrid.rows';
import type { GridColumn } from './DataGrid.types.native';

/** What a body cell shows: the column's `cell`, else its value as text. */
export const gridCellContent = <T extends Record<string, unknown>>(
  column: GridColumn<T>,
  value: unknown,
  row: T,
  index: number,
): React.ReactNode => (column.cell ? column.cell({ value, row, rowIndex: index, col: column }) : String(value ?? ''));

/** A grid column in the words the fit reads: its laid-out width and floor, its type, and the column itself. */
interface GridFitColumn<T> extends FitColumn {
  column: GridColumn<T>;
}

const gridReader = <T extends Record<string, unknown>>(): CellReader<GridFitColumn<T>, T> => ({
  value: (fit, row) => cellValue(row, fit.column),
  text: (fit, value, row, index) => plainText(gridCellContent(fit.column, value, row, index)),
});

/**
 * Each column's fitted floor in design px, where the fit raised it; undefined
 * where it did not. `cap` is a virtual row's font-scale cap, where an amount
 * stays on one line, drawn at that scale. The width a fraction gives is read as its percent first,
 * so a fraction-wide column is a fixed one, as `layoutColumns` holds it.
 * `containers` are the measured containers a column's `widthFrom` reads, so the
 * floor is the one of the width the column has now.
 */
export const fitGridColumns = <T extends Record<string, unknown>>(
  columns: readonly GridColumn<T>[],
  rows: readonly T[],
  type: TableDensity,
  fontScale: number,
  cap?: number,
  containers: ContainerWidths = NO_CONTAINER,
): (number | undefined)[] => {
  const shaped = columns.map(column => ({
    width: gridColumnWidth(widthNow(column, containers)),
    minWidth: gridColumnPx(column.minWidth),
    minChars: column.minChars,
    type: column.type,
    column,
  }));
  const fitted = fitColumns(shaped, rows, gridReader<T>(), {
    fontSize: TABLE_DENSITY_METRICS[type].fontSize,
    padding: GRID_CELL_PADDING[1],
    fontScale,
    cap,
  });
  return fitted.map((fit, at) => (fit === shaped[at] ? undefined : fit.minWidth));
};

const dp = (theme: UiTheme, design: number): number => design * theme.density.factor;

/** One line of a cell's text, at font scale 1, in dp. */
const gridLineHeight = (theme: UiTheme, type: TableDensity): number => {
  const style = cellTextStyle(theme, type);
  const fontSize = style.fontSize ?? dp(theme, TABLE_DENSITY_METRICS[type].fontSize);
  return typeof style.lineHeight === 'number' ? style.lineHeight : fontSize * 1.5;
};

/** The room for text in a fixed row of `height` dp, inside the cell's padding and the row's rule. */
const gridRoom = (theme: UiTheme, height: number): number => textRoom(height, dp(theme, GRID_CELL_PADDING[0]));

/**
 * How many lines of a cell's text fit a fixed row, inside the cell's padding
 * and the row's rule, at the reader's font scale (FUT-8673); at least one.
 */
export const gridCellLines = (theme: UiTheme, type: TableDensity, height: number, fontScale = 1): number =>
  linesThatFit(gridRoom(theme, height), gridLineHeight(theme, type), fontScale);

/** The largest font scale a fixed row's text may take, so one line always fits it (FUT-8673). */
export const gridScaleCap = (theme: UiTheme, type: TableDensity, height: number): number =>
  fontScaleCap(gridRoom(theme, height), gridLineHeight(theme, type));
