import Box from '@mui/material/Box/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { VISUALLY_HIDDEN_SX } from '../../../platform/visually-hidden';
import { rem } from '../../../tokens/relative';

import { TABLE_DENSITY_METRICS } from './Table.metrics';
import { FIXED_CELL } from './Table.beside';
import type { ColumnConfig, TableDensity, TableVerticalAlign } from './Table.types';

/**
 * What a column's own look and words add to its web cells. A column that sets
 * none of them adds nothing: no style, no element.
 */

const cellStyle = (
  theme: Theme,
  shaded: boolean | undefined,
  verticalAlign: TableVerticalAlign | undefined,
): React.CSSProperties | undefined =>
  shaded || verticalAlign
    ? { backgroundColor: shaded ? theme.palette.action.hover : undefined, verticalAlign }
    : undefined;

/** The width a table with `sections` or a fixed column shows, which `useShownWidth` keeps on its scroller. */
export const SHOWN_WIDTH = '--table-shown-width';

/** Marks a fixed column's cell, for `useShownWidth` to measure and `keepBeside` to know. */
export const fixedMark = (fixed: boolean): object => ({ [FIXED_CELL]: fixed || undefined });

/** The most a fixed column takes, so the others always have room to pass (of the window until it is measured). */
export const FIXED_MAX_WIDTH = `calc(var(${SHOWN_WIDTH}, 100vw) / 2)`;

/** What a row lays over the table, and what the table lays over the paper: a fixed cell lays both again. */
export const ROW_TINT = '--table-row-tint';
export const SURFACE_TINT = '--table-surface-tint';

const wash = (color: string): string => `linear-gradient(${color}, ${color})`;

/**
 * A fixed column's cell: it sticks to the scroller's edge on an opaque ground,
 * since the other columns pass under it, and lays the washes its ground hides
 * over that. A long word breaks rather than widen it.
 */
const fixedCellStyle = (
  theme: Theme,
  shaded: boolean | undefined,
  verticalAlign: TableVerticalAlign | undefined,
): React.CSSProperties => ({
  position: 'sticky',
  insetInlineStart: 0,
  // Over what a passing cell may raise: a `Badge` sits at 1.
  zIndex: 2,
  boxSizing: 'border-box',
  maxWidth: FIXED_MAX_WIDTH,
  overflowWrap: 'break-word',
  backgroundColor: theme.palette.background.paper,
  backgroundImage: [
    ...(shaded ? [wash(theme.palette.action.hover)] : []),
    wash(`var(${ROW_TINT})`),
    wash(`var(${SURFACE_TINT})`),
  ].join(', '),
  verticalAlign,
});

/** A body cell's ground and vertical place; a `fixed` one's hold on the scroller's edge too. */
export const bodyCellProps = (theme: Theme, column: ColumnConfig, fixed = false): { style?: React.CSSProperties } => ({
  ...fixedMark(fixed),
  style: (fixed ? fixedCellStyle : cellStyle)(theme, column.shaded, column.verticalAlign),
});

/** A header cell's, whose vertical place may be its own. */
export const headerCellStyle = (theme: Theme, column: ColumnConfig, fixed = false): React.CSSProperties | undefined =>
  (fixed ? fixedCellStyle : cellStyle)(theme, column.shaded, column.headerVerticalAlign ?? column.verticalAlign);

/** A section's heading: as low as its words, which break rather than widen the table. */
export const sectionCellStyle = (theme: Theme): React.CSSProperties => ({
  height: 'auto',
  fontWeight: 600,
  overflowWrap: 'anywhere',
  color: theme.palette.text.secondary,
  backgroundColor: theme.palette.action.hover,
});

/** A column's `width`/`minWidth` as CSS: a number is design px, a string as given. */
const columnLength = (theme: Theme, value: number | string | undefined): string | undefined =>
  typeof value === 'number' ? rem(theme, value) : value;

/** A header cell's widths; a fixed column's `minWidth`, which wins over a `maxWidth`, stops at the most it may take. */
export const headerWidths = (theme: Theme, column: ColumnConfig, fixed: boolean): React.CSSProperties => {
  const minWidth = columnLength(theme, column.minWidth);
  return {
    minWidth: fixed && minWidth ? `min(${minWidth}, ${FIXED_MAX_WIDTH})` : minWidth,
    width: columnLength(theme, column.width),
  };
};

/**
 * The heading's words, which stay at the scroller's left edge while the rows
 * scroll sideways: the cell spans the table, so it is the words that stick, a
 * compact cell's padding in, and wrap within the scroller less their cell's own
 * padding (within the window until it is measured, as in a server's first
 * draw). The pixel more is what the measure may round away: without it, words
 * exactly as wide as the table take a second line.
 */
export const sectionTitleStyle = (theme: Theme, density: TableDensity = 'normal'): React.CSSProperties => {
  const inset = rem(theme, TABLE_DENSITY_METRICS.compact.cellPadding[1]);
  const padding = rem(theme, TABLE_DENSITY_METRICS[density].cellPadding[1]);
  return {
    position: 'sticky',
    insetInlineStart: inset,
    width: 'fit-content',
    maxWidth: `min(100%, calc(var(${SHOWN_WIDTH}, 100vw) - 2 * ${padding} + ${rem(theme, 1)}))`,
  };
};

/** `verticalAlign` for a virtual cell, whose content is placed in a flex box. */
export const VIRTUAL_ALIGN: Record<TableVerticalAlign, React.CSSProperties['alignItems']> = {
  top: 'flex-start',
  middle: 'center',
  bottom: 'flex-end',
};

/**
 * A cell's content under its column's `cellLabel`: the words as hidden text,
 * which every screen reader reads in a table cell (an `aria-label` on a `<td>`
 * is not), and what is drawn hidden from it. No words, the content as it is.
 */
export const spokenContent = (
  column: ColumnConfig,
  rowData: Record<string, unknown>,
  content: React.ReactNode,
): React.ReactNode => {
  const words = column.cellLabel?.(rowData[column.key], rowData);
  if (!words) return content;
  return (
    <>
      <Box component="span" sx={VISUALLY_HIDDEN_SX}>
        {words}
      </Box>
      <Box aria-hidden="true" sx={{ display: 'contents' }}>
        {content}
      </Box>
    </>
  );
};
