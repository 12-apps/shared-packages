/** Real px at every density, never through `rem()`: a finger does not shrink when the text does. */
export { TAP_FLOOR_PX as TOAST_BUTTON_MIN } from '../../../platform/tap-reach';

/** What both renderers draw the toast with: design px (the web reads them through `rem()`), ratios and alphas. */
export const TOAST_LAYER_EDGE_GAP = 12;

export const TOAST_SURFACE = {
  radius: 12,
  shadow: { y: 10, blur: 28, alpha: 0.28 },
  enterMs: 160,
  enterFromY: -8,
  focusRing: { width: 2, offset: 2 },
} as const;

/** The turned-over palette's alphas, all of the card's ink. */
export const TOAST_INVERSE_ALPHA = {
  secondary: 0.72,
  disabledText: 0.5,
  divider: 0.24,
  hover: 0.08,
  selected: 0.16,
  focus: 0.24,
  disabled: 0.4,
  disabledBackground: 0.12,
} as const;

export const TOAST_GLYPH_SIZE = 20;
export const TOAST_SPINNER = { size: 18, stroke: 2 } as const;
/** The width under which the sentence stops sharing its row with the buttons. */
export const TOAST_SENTENCE_BASIS = 192;

/** A long message on a short screen: under this height of text (two lines) it is never cut. */
export const TOAST_SENTENCE_FLOOR = 40;
/** Beside a sentence, inside its scroller, in spacing units: a letter leans out of its line by less. */
export const TOAST_SENTENCE_SIDE = 0.5;
/** The card's paddings, the sentence's and the gap over the buttons, together. */
export const TOAST_CARD_REST = 28;
/** The most a button can need of the card's height: a line of its own, with the gap over it. */
export const TOAST_BUTTON_ROOM = 48;
