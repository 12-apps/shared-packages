import type * as React from 'react';

/**
 * THE OPTIONS OF ONE QUESTION, FOR BOTH RENDERERS (ADR 0190).
 *
 * Two options are two equal columns when the widest one, twice, and the gap
 * fit the row; otherwise both stack, whole. Never one row broken into two
 * ragged lines, never a sideways scroll. The row's own space decides, never
 * the window's. Three or more always stack; one is as wide as a column of two.
 */
export interface ChoiceRowBaseProps {
  /**
   * The options, first to last: a `Button` or a `RowButton` each. An option
   * needs no `fullWidth`: it fills its column, or the row when stacked.
   * `null` and `false` are no option, a Fragment's children are its own.
   */
  children?: React.ReactNode;

  /**
   * Names the options as one group for assistive technology (the question they
   * answer). Without it the row is no group.
   */
  label?: string;

  /**
   * The widest a row of two gets, in design px. A lone option stops at half of
   * it; three or more take the whole row. Unset, nothing is capped.
   */
  maxWidth?: number;

  /** Between columns and between rows, in spacing units. */
  gap?: number;

  /** Test id of the group. Every other `data-*` lands on the group too. */
  dataTestId?: string;
}
