import type { BoxBackground, BoxBorderColor } from './Box.base';
import type { WordsAroundProps } from '../../../platform/words-around';

/** What a box changes under the pointer, in the values `bg` and `borderColor` take. */
export interface BoxHover {
  /** The ground, in place of `bg` and `tint`. Name `ink="onFill"` on the words inside only where it is a fill of the palette (`primary`, `error`…): on `selected`, `hover` or a soft ground it can fall to 3.2:1. */
  bg?: BoxBackground;
  /** The colour of the border the box has; it adds none. */
  borderColor?: BoxBorderColor;
  /** The box drawn 3px higher, over the theme's shadow 3 in place of its own `shadow`; nothing around it moves. `transition="lift"` eases it. With less motion asked for, the shadow alone. */
  lift?: boolean;
}

/** WHAT A BOX SAYS ABOUT THE POINTER OVER IT, ABOUT ITS CHILDREN AS A GROUP, AND ABOUT THE WORDS INSIDE. */
export interface BoxGroupProps extends WordsAroundProps {
  /**
   * What changes while a pointer that can hover (a mouse, a pen) is over the
   * box. A touch never turns it on. On native, only where the platform has a
   * pointer.
   */
  hover?: BoxHover;
  /**
   * The theme's divider between the children of a flex box, never before the
   * first or after the last, turning with `direction` under `below`. It
   * touches the child after it: pad the children rather than set `gap`.
   */
  divided?: boolean;
  /**
   * How the children of a flex box share its room along `direction`: `equal`
   * gives each the same, whatever it holds; `natural` starts from each one's
   * own size and shares what is left. It wins over a child's `flex`, `grow`,
   * `shrink` and `basis`.
   */
  share?: 'equal' | 'natural';
  /** With nothing drawn inside, the box is out of the layout: no padding, no ground, no gap of its parent. */
  hideWhenEmpty?: boolean;
}
