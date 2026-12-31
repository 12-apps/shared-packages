import type * as React from 'react';

/**
 * THE OPTIONS OF ONE QUESTION, FOR BOTH RENDERERS (ADR 0190).
 *
 * Two options are two equal columns when the widest one, twice, and the gap
 * fit the row; otherwise both stack, whole. Never one row broken into two
 * ragged lines, never a sideways scroll. The row's own space decides, never
 * the window's. Three or more stack, unless `oneLineWhenAllFit` gives them the
 * rule of two; one is as wide as a column of two. Under `mainFirst` the line is
 * not of equal columns: every option but the main one is as wide as its label.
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
   * Three or more options share ONE line, in equal columns, while every one of
   * them fits its column whole, and all stack otherwise: never some on the
   * line and the rest below it. Two do so without it. Defaults to `false`:
   * three or more stack whatever the room.
   */
  oneLineWhenAllFit?: boolean;

  /**
   * The first option is the main one, and any number of them share ONE line
   * while their labels fit it together: the others as wide as their labels, in
   * reverse, and the main one last, taking the rest. Otherwise all stack, the
   * main one on top. Tab follows the order drawn. The row says which it is in
   * `data-layout` (`line` or `stack`). Defaults to `false`.
   */
  mainFirst?: boolean;

  /**
   * The widest a row of two gets, in design px, and a longer one under
   * `oneLineWhenAllFit` or `mainFirst`. A lone option stops at half of it; three or more that
   * always stack take the whole row. Unset, nothing is capped.
   */
  maxWidth?: number;

  /** Between columns and between rows, in spacing units. */
  gap?: number;

  /** Test id of the group. Every other `data-*` lands on the group too. */
  dataTestId?: string;
}
