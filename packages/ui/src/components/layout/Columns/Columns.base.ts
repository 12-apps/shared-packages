import type * as React from 'react';

/**
 * COLUMNS BY THE BOX'S OWN WIDTH, FOR BOTH RENDERERS.
 *
 * One column while the box is narrower than `from`; from `from` up, the
 * children sit side by side in the given fractions (`[3, 2]` is the web's
 * `minmax(0, 3fr) minmax(0, 2fr)`). The threshold is the width the box is
 * GIVEN, never the window's: a narrow pane on a computer stacks the same as a
 * phone does (components-guidelines.md: a component answers to the space it
 * is given). Both renderers measure the box itself: the web in a layout effect
 * and a ResizeObserver, native through its `onLayout`.
 */
export type ColumnsAlign = 'start' | 'center' | 'end' | 'stretch';

export interface ColumnsBaseProps {
  /** Each column's share of the width once the box is wide enough; `[1, 1]` halves it. */
  columns: readonly number[];
  /** The box width, in px, from which the columns sit side by side. */
  from: number;
  /** Between the columns and between the rows, in spacing units. */
  gap?: number;
  /** Where a column shorter than its row sits; `stretch` (the default) fills the row. */
  align?: ColumnsAlign;
  children?: React.ReactNode;
  testID?: string;
  dataTestId?: string;
}
