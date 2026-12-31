import type { BoxLengthExpression } from './box-expression';

/** `Box`'s padding, margin and gap props (re-exported by `Box.base`). */

/** A margin: spacing units, or `auto`, which takes the free room on that side (pushes the box to the far end). */
export type BoxMargin = number | 'auto';

/**
 * A padding: spacing units, or `'rem(N)'`, a length drawn at N px in the design
 * that follows the type scale, as `radius` spells it; native draws N dp.
 */
export type BoxPadding = number | `rem(${number})`;

export interface BoxSpacingProps {
  p?: BoxPadding;
  px?: BoxPadding;
  py?: BoxPadding;
  pt?: BoxPadding;
  /**
   * Spacing units, or a CSS length expression ({@link BoxLengthExpression}):
   * `pr="var(--edge-room, 0px)"`. Native draws none: `px` or `p` gives that side there.
   */
  pr?: BoxPadding | BoxLengthExpression;
  pb?: BoxPadding;
  pl?: BoxPadding;
  m?: BoxMargin;
  mx?: BoxMargin;
  my?: BoxMargin;
  mt?: BoxMargin;
  mr?: BoxMargin;
  mb?: BoxMargin;
  ml?: BoxMargin;
  /** Between children. Setting it makes the box a flex container. */
  gap?: number;
  /** Between rows of a wrapping box only; wins over `gap` on that axis. Makes the box a flex container. */
  rowGap?: number;
  /** Between the children along a row only; wins over `gap` on that axis. Makes the box a flex container. */
  columnGap?: number;
}
