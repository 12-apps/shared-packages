import type { BoxBaseProps, BoxDirection } from './Box.base';
import type { BoxPx } from './box-px';

/** THE ENTRIES `below` TAKES: which containers each one asks, and what the box changes there. */

/** What a `below` entry changes while it holds. */
export interface BoxBelowChanges {
  /** Let a flex row's children wrap onto more lines. */
  wrap?: boolean;
  /** Take the box out of the layout: a sentence that leaves whole rather than as "Qu…". */
  hidden?: boolean;
  direction?: BoxDirection;
  /** A grid's columns there (`1`: one column on a phone). A box that is no grid is one while the entry holds. */
  columns?: BoxBaseProps['columns'];
  /** A grid's rows there, one track each (two stacked rows once the columns fold to one; web, see NATIVE-NOTES). */
  rows?: BoxBaseProps['rows'];
  /** A `sticky` box takes no room in the flow there (or takes it back): the box's own `takesNoRoom`. Web only. */
  takesNoRoom?: boolean;
  /** The box's right padding there: spacing units, or a CSS length expression (web), as the box's own `pr`. */
  pr?: BoxBaseProps['pr'];
  /**
   * The least height and width of every button and link inside the box
   * there: a touch floor under controls the box is handed and does not draw.
   * Design px through the type scale, or `'px(40)'`, that very px ({@link BoxPx}).
   * Web only: a device cannot restyle a child's control (see NATIVE-NOTES).
   */
  minTapSize?: number | BoxPx;
}

/** A container width: design px through the type scale, or `px(N)`, that very px whatever the text size ({@link BoxPx}). */
export type BoxContainerLine = number | BoxPx;

interface BoxBelowContainer extends BoxBelowChanges {
  /**
   * Draw the box ONLY while this entry holds: the other side of `hidden`, for
   * the twin that takes a hidden one's place. With several such entries, one
   * that holds is enough; a `hidden` that holds still hides the box.
   */
  show?: boolean;
  container?: string;
  phoneOrTouch?: never;
}

/**
 * What a box changes while its CONTAINER is narrower than `width`: the space
 * it is given, never the viewport's. `container` names the
 * ancestor box (its `container` prop) to measure; unset, the nearest one.
 * With `from` too, the entry holds between the two: `from` in, `width` out.
 */
export interface BoxBelowWidth extends BoxBelowContainer {
  width: BoxContainerLine;
  from?: BoxContainerLine;
}

/** The same, going up: while the container is at least `from` wide, and under `width` when there is one. */
export interface BoxBelowFrom extends BoxBelowContainer {
  from: BoxContainerLine;
  width?: BoxContainerLine;
}

/**
 * What a box changes on a phone or a touch screen: a viewport under the
 * theme's `md` (900) or a coarse pointer, whatever the box's own width. For
 * the separator that belongs to an inline action (" · Copiar…") and leaves
 * once that action takes its own tap-sized line (`Button` `inline`, the same
 * rule). Native is always a phone or a touch screen, so it always holds there.
 */
export interface BoxBelowPhoneOrTouch extends BoxBelowChanges {
  phoneOrTouch: true;
  width?: never;
  from?: never;
  show?: never;
  container?: never;
}

export type BoxBelow = BoxBelowWidth | BoxBelowFrom | BoxBelowPhoneOrTouch;
