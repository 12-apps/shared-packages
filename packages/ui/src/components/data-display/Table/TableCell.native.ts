/**
 * The guards every native data cell takes, shared by the native Table
 * (`TableParts.native.tsx`) and the native DataGrid (`DataGrid.parts.native.tsx`)
 * so the two never drift apart again (FUT-8673):
 *
 * - the clip: a cell never paints over the next column (FUT-8543);
 * - the fit: a column whose values stay whole is at least as wide as its
 *   widest unbreakable value, at the reader's font scale (FUT-8543);
 * - the name: a cell says its column on a device, which has no grid role to
 *   pair it with its header (FUT-8553);
 * - the lines: a fixed row counts the reader's font scale in the lines its
 *   text shows, and caps that scale so one line always fits (FUT-8555).
 */
import React from 'react';
import { Platform, type ViewStyle } from 'react-native';

import { estimateText } from '../HeatMap/heat-map-measure.base';

import { isFixedWidth } from './Table.layout';
import { TABLE_COLUMN_MIN_WIDTH } from './Table.metrics';
import type { ColumnConfig } from './Table.types.native';
import { cellText } from './TableCellWords.native';

/** A cell's clip: whatever it holds stays inside its column. */
export const CELL_CLIP: ViewStyle = { overflow: 'hidden' };

/** What the keeps-whole rule reads off a column: the Table's `align`, the DataGrid's `type`. */
export interface WholeRuleColumn {
  align?: 'left' | 'center' | 'right';
  type?: string;
}

/**
 * Whether a cell's value stays whole, never ellipsized: a number, a number or
 * currency column's value, or any value in a right- or centre-aligned column.
 * Cutting one would show a different value, so it wraps instead.
 */
export const keepsWhole = (column: WholeRuleColumn, value: unknown): boolean =>
  typeof value === 'number' ||
  column.align === 'right' ||
  column.align === 'center' ||
  column.type === 'number' ||
  column.type === 'currency';

/** The widths a fitted column is laid out from, in the words `layoutColumns` reads. */
export interface FitColumn extends WholeRuleColumn {
  width?: number | string;
  minWidth?: number;
  /** The characters of text the column always has room for, at the reader's font scale. */
  minChars?: number;
}

/** How a component reads a cell: its value, and the text it shows for that value (null when it shows no text). */
export interface CellReader<C, R> {
  value: (column: C, row: R, index: number) => unknown;
  text: (column: C, value: unknown, row: R, index: number) => string | null;
}

/**
 * The type size, horizontal cell padding (design px) and reader's font scale a
 * column is fitted at. `cap` is a fixed row's font-scale cap: there a whole
 * value has room for one line only, drawn at the capped scale.
 */
export interface FitMetrics {
  fontSize: number;
  padding: number;
  fontScale: number;
  cap?: number;
}

/** A character's width in em, where a column asks for its room in characters: a digit's, in the widest system face. */
const CHARACTER_EM = 0.6;

/** The width of a text's widest run without a space, in design px at `fontSize`. */
const runWidth = (text: string, fontSize: number): number =>
  Math.max(...text.split(/\s+/).map(run => estimateText(run, fontSize)));

/**
 * The widest of a column's whole values, in design px at `fontSize`: the
 * whole text, spaces included, when it must stay on one line; else its widest
 * run without a space, where it may wrap.
 */
const widestWhole = <C extends FitColumn, R>(
  column: C,
  rows: readonly R[],
  read: CellReader<C, R>,
  fontSize: number,
  oneLine: boolean,
): number => {
  let widest = 0;
  rows.forEach((row, index) => {
    const value = read.value(column, row, index);
    const text = keepsWhole(column, value) ? read.text(column, value, row, index) : null;
    if (text) widest = Math.max(widest, oneLine ? estimateText(text.trim(), fontSize) : runWidth(text, fontSize));
  });
  return widest;
};

/**
 * The columns, each whose whole values, or whose `minChars`, need more than its
 * `minWidth` raised to fit them. Native lays the columns out itself, so nothing in a cell widens
 * its column as the web's `<table>` does; an amount with no space cannot wrap,
 * so its column takes the widest such run, at the reader's font scale, plus
 * the cell's padding. In a fixed row (`cap` given) a whole value has room for
 * one line only, so its column takes the whole text, spaces included, at the
 * scale it is drawn at (FUT-8673). A column left as it was is returned as the
 * same object.
 */
export const fitColumns = <C extends FitColumn, R>(
  columns: readonly C[],
  rows: readonly R[],
  read: CellReader<C, R>,
  { fontSize, padding, fontScale, cap }: FitMetrics,
): C[] =>
  columns.map(column => {
    const widest = widestWhole(column, rows, read, fontSize, cap !== undefined);
    const room = Math.max(widest, (column.minChars ?? 0) * CHARACTER_EM * fontSize);
    if (room === 0) return column;
    const scale = cap === undefined ? fontScale : Math.min(fontScale, cap);
    const needed = Math.ceil(room * scale + 2 * padding);
    // A shared column already has the default floor; a fixed one (number, px or percent) only its width.
    const floor = column.minWidth ?? (isFixedWidth(column.width) ? 0 : TABLE_COLUMN_MIN_WIDTH);
    return needed > floor ? { ...column, minWidth: needed } : column;
  });

/**
 * A body cell's name on a device: `"<column>, <text>"` when what the cell
 * shows is words (`cellText`). The web's grid and table roles already pair a
 * cell with its header, so it gets none there, nor does a cell whose column has no text name (an
 * empty one included, so no cell is named `", <text>"`).
 */
export const cellName = (column: string | null | undefined, content: React.ReactNode): string | undefined => {
  if (Platform.OS === 'web' || !column) return undefined;
  const text = cellText(content);
  return text === null ? undefined : `${column}, ${text}`;
};

/**
 * A comparison's cell name (FUT-9402): `"<row>, <column>, <value>"` on a
 * device, each left out when it has no words; an empty cell so says its row
 * and column. `value` is `null` for a cell that draws no text and was given no
 * words: it keeps no name, so what it holds stays reachable.
 */
export const comparedCellName = (row: string | undefined, column: string, value: string | null): string | undefined =>
  value === null ? undefined : [row, column, value].filter(Boolean).join(', ') || undefined;

/** The props that give a cell its device name: read as one element, under that name. */
export const cellNameProps = (name: string | undefined): { accessible?: boolean; 'aria-label'?: string } =>
  name === undefined ? {} : { accessible: true, 'aria-label': name };

/** Whether the table compares (FUT-9402): its cells are named by their rows or by words of their own. */
export const compares = (columns: readonly ColumnConfig[]): boolean =>
  columns.some(column => column.rowHeader === true || column.cellLabel !== undefined);

/** What a row's cells are named from. */
interface SpokenRow {
  columns: readonly ColumnConfig[];
  rowData: Record<string, unknown>;
}

/** The words a cell is known by: its column's `cellLabel`, else the text it shows; null when it has neither. */
const cellWords = (props: SpokenRow, column: ColumnConfig, content: React.ReactNode): string | null =>
  column.cellLabel?.(props.rowData[column.key], props.rowData) || cellText(content);

/** The row's own name: the words of its `rowHeader` cells. */
export const rowName = (props: SpokenRow, contents: React.ReactNode[]): string | undefined =>
  props.columns
    .map((column, at) => (column.rowHeader ? cellWords(props, column, contents[at]) : null))
    .filter(Boolean)
    .join(', ') || undefined;

/**
 * How a screen reader names one cell. A device hears the row, the column and
 * the value; react-native-web's grid roles pair the first two themselves, so
 * there a cell carries only its `cellLabel`. A table with neither a
 * `rowHeader` nor a `cellLabel` keeps the name it always had.
 */
export const spokenProps = (props: SpokenRow, column: ColumnConfig, content: React.ReactNode, row: string | undefined) => {
  if (Platform.OS === 'web') {
    const words = column.cellLabel?.(props.rowData[column.key], props.rowData);
    return words ? { 'aria-label': words } : {};
  }
  if (!compares(props.columns)) return cellNameProps(cellName(column.label, content));
  return cellNameProps(comparedCellName(column.rowHeader ? undefined : row, column.label, cellWords(props, column, content)));
};

/** The room for text in a fixed row of `height` dp: inside the cell's vertical padding (dp) and the row's 1 px rule. */
export const textRoom = (height: number, paddingY: number): number => height - 2 * paddingY - 1;

/** How many lines of `lineHeight` fit `room` at the reader's font scale; at least one. */
export const linesThatFit = (room: number, lineHeight: number, fontScale = 1): number =>
  Math.max(1, Math.floor(room / (lineHeight * fontScale)));

/**
 * The largest font scale a fixed row's text may take (`maxFontSizeMultiplier`):
 * the one at which one line still fits, never under 1. A fixed row cannot
 * grow, so a reader's larger text stops where one line would be cut.
 */
export const fontScaleCap = (room: number, lineHeight: number): number => Math.max(1, room / lineHeight);
