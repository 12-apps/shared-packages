import Box from '@mui/material/Box/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { VISUALLY_HIDDEN_SX } from '../../../platform/visually-hidden';
import { rem } from '../../../tokens/relative';

import { TABLE_DENSITY_METRICS } from './Table.metrics';
import type { ColumnConfig, TableVerticalAlign } from './Table.types';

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

/** A body cell's ground and vertical place. */
export const bodyCellStyle = (theme: Theme, column: ColumnConfig): React.CSSProperties | undefined =>
  cellStyle(theme, column.shaded, column.verticalAlign);

/** A header cell's, whose vertical place may be its own. */
export const headerCellStyle = (theme: Theme, column: ColumnConfig): React.CSSProperties | undefined =>
  cellStyle(theme, column.shaded, column.headerVerticalAlign ?? column.verticalAlign);

/** A section's heading: as low as its words, which break rather than widen the table. */
export const sectionCellStyle = (theme: Theme): React.CSSProperties => ({
  height: 'auto',
  fontWeight: 600,
  overflowWrap: 'anywhere',
  color: theme.palette.text.secondary,
  backgroundColor: theme.palette.action.hover,
});

/** The width a sectioned table's scroller shows, which `useShownWidth` keeps on it. */
export const SHOWN_WIDTH = '--table-shown-width';

/**
 * The heading's words, which stay at the scroller's left edge while the rows
 * scroll sideways: the cell spans the table, so it is the words that stick, a
 * compact cell's padding in, and wrap within the scroller whatever the padding
 * (within the window until it is measured, as in a server's first draw).
 */
export const sectionTitleStyle = (theme: Theme): React.CSSProperties => {
  const inset = rem(theme, TABLE_DENSITY_METRICS.compact.cellPadding[1]);
  const widestPadding = rem(theme, TABLE_DENSITY_METRICS.comfortable.cellPadding[1]);
  return {
    position: 'sticky',
    insetInlineStart: inset,
    width: 'fit-content',
    maxWidth: `min(100%, calc(var(${SHOWN_WIDTH}, 100vw) - 2 * ${widestPadding}))`,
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
