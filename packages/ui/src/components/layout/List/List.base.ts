import type * as React from 'react';

/**
 * A PLAIN LIST, ON BOTH RENDERERS.
 *
 * Rows stacked in a column with a gap, and nothing drawn around them: no
 * bullets (unless `bullets` asks for them), no indent, no margin. The web
 * draws the semantic `<ul>` and `<li>`; native draws a `View` with
 * `role="list"` and one with `role="listitem"` per item. A row that is itself a card is a `<Card as="li">` straight inside the
 * list, with no `List.Item` around it.
 *
 * This file imports no MUI and no react-native: it is in both declaration
 * outputs.
 */
/**
 * One column: a number is a share of the width the other columns leave, as in
 * `Columns`; `'auto'` is as wide as the widest cell any row has in it.
 */
export type ListTrack = number | 'auto';

export interface ListColumns {
  /** The columns, first to last: `[1, 'auto', 'auto']` is a text that fills, then two actions. */
  tracks: readonly ListTrack[];
  /**
   * The list's OWN width, in px, from which the columns are on. Below it each
   * cell of a row takes a line of its own. Without it they are always on.
   */
  from?: number;
  /** Between the columns, in spacing units. Default 0. */
  gap?: number;
  /** Between a row's cells while each takes a line of its own, in spacing units. Default 0. */
  stackGap?: number;
}

export interface ListBaseProps {
  children?: React.ReactNode;
  /** Between rows, in spacing units (`1.5` is 12px). Default 0. */
  gap?: number;
  /**
   * Column tracks every row shares: each `List.Cell` sits in the column it
   * names, so an action starts at one edge in every row, whichever cells a
   * row has. Without it a row lays out its own children.
   * With `bullets` too, `columns` wins: no disc and no indent.
   */
  columns?: ListColumns;
  /**
   * Draw a disc before each `List.Item`, the rows indented 20px to make room
   * for it: a list of sentences. Without it nothing is drawn. On native a row
   * that is a `Card as="li"` draws none. With `columns` it does nothing: a
   * row in columns draws no disc and no indent.
   */
  bullets?: boolean;
  /** The list's accessible name, when the heading above it does not give one. */
  'aria-label'?: string;
  testID?: string;
  dataTestId?: string;
  'data-testid'?: string;
}

export interface ListItemBaseProps {
  children?: React.ReactNode;
  /** Padding above and below the row, in spacing units. Default 0. */
  py?: number;
  /** A hairline in the theme's divider along one edge of the row: `'top'` on every row but the first. */
  bordered?: 'top' | 'bottom';
  testID?: string;
  dataTestId?: string;
  'data-testid'?: string;
}

export interface ListCellBaseProps {
  /** The column the cell sits in, counted from 1. A row's cells are given in column order, one per column. */
  column: number;
  children?: React.ReactNode;
  testID?: string;
  dataTestId?: string;
  'data-testid'?: string;
}

/** The id the list answers to when the caller names none. */
export const LIST_TEST_ID = 'list';
