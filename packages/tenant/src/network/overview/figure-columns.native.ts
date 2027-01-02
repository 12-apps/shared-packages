/**
 * The device's side of `figure-columns.ts`: same names. A device's figure is as
 * wide as the reader's font size makes it, so one decision is taken for the
 * whole table from the figures on the screen: each column is as wide as its
 * widest figure, and if the columns do not fit the line, the header and every
 * row stack (FUT-9782). Decided row by row, a row with a long figure stacked
 * alone, its figures away from the labels they stand under.
 */
import { useState } from 'react';

import type { FigureColumns } from './figure-columns.types';
import { columnsLine, FIGURE_CELL } from './row-line';

interface Laid {
  readonly nativeEvent: { readonly layout: { readonly width: number } };
}

/** A difference in a width under this is the screen's rounding, not a new width. */
const SAME = 0.5;
const LINE = 'line';
const cellKey = (row: string, column: string): string => `cell/${row}/${column}`;

export function useFigureColumns(rows: readonly string[], columns: readonly string[]): FigureColumns {
  const [measured, setMeasured] = useState<Readonly<Record<string, number>>>({});
  const watch = (key: string) => ({
    onLayout: ({ nativeEvent }: Laid): void => {
      const { width } = nativeEvent.layout;
      setMeasured((was) => (Math.abs((was[key] ?? -1) - width) < SAME ? was : { ...was, [key]: width }));
    },
  });
  // Only the rows on the screen count: a closed group's longest figure holds no column.
  const widths = columns.map((column) => Math.max(FIGURE_CELL, ...rows.map((row) => measured[cellKey(row, column)] ?? 0)));
  const line = measured[LINE];
  return {
    widths,
    stacked: line !== undefined && columnsLine(widths) > line,
    line: watch(LINE),
    figure: (row, column) => watch(cellKey(row, column)),
  };
}
