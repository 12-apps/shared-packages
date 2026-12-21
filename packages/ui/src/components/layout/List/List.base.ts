import type * as React from 'react';

/**
 * A PLAIN LIST, ON BOTH RENDERERS.
 *
 * Rows stacked in a column with a gap, and nothing drawn around them: no
 * bullets (unless `bullets` asks for them), no indent, no margin. The web draws the semantic `<ul>` and `<li>`;
 * native draws a `View` with `role="list"` and one with `role="listitem"` per
 * item. A row that is itself a card is a `<Card as="li">` straight inside the
 * list, with no `List.Item` around it.
 *
 * This file imports no MUI and no react-native: it is in both declaration
 * outputs.
 */
export interface ListBaseProps {
  children?: React.ReactNode;
  /** Between rows, in spacing units (`1.5` is 12px). Default 0. */
  gap?: number;
  /**
   * Draw a disc before each `List.Item`, the rows indented 20px to make room
   * for it: a list of sentences. Without it nothing is drawn. On native a row
   * that is a `Card as="li"` draws none.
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
  testID?: string;
  dataTestId?: string;
  'data-testid'?: string;
}

/** The id the list answers to when the caller names none. */
export const LIST_TEST_ID = 'list';

/** How far `bullets` indents the rows, in spacing units (20px). */
export const LIST_BULLET_INDENT = 2.5;
