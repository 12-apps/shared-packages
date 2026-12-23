/**
 * THE NUMBERS BOTH `Blockquote` RENDERERS DRAW WITH, in px.
 *
 * `Blockquote.tsx` derives its rem from these (`rem()` in the theme) and
 * `Blockquote.native.tsx` draws them as they are. Ratios and `em` values stay
 * relative; the native side multiplies them out, because React Native's
 * `lineHeight` and margins are absolute.
 */
export const BLOCKQUOTE_FONT_SIZE = 18;
export const BLOCKQUOTE_LINE_HEIGHT = 1.6;
/** `margin: 1.5em 0` — in the quote's own type. */
export const BLOCKQUOTE_MARGIN_Y_EM = 1.5;

/** `default`: the rule down the left edge, and the hue's wash behind the text. */
export const DEFAULT_RULE_WIDTH = 4;
export const DEFAULT_WASH_ALPHA = 0.05;

/** `bordered`: the hue's faint border and wash, and the gradient ring drawn over the border. */
export const BORDERED_BORDER_WIDTH = 2;
export const BORDERED_BORDER_ALPHA = 0.2;
export const BORDERED_WASH_ALPHA = 0.03;
/** The ring's thickness, and how far it reaches out from the padding edge into the border. */
export const BORDERED_RING_WIDTH = 2;
export const BORDERED_RING_OUTSET = 1;

/** `citation`: the card's ground, its hairline, and the dark mode's blur. */
export const CITATION_PAPER_ALPHA_DARK = 0.8;
export const CITATION_CANVAS_ALPHA_LIGHT = 0.95;
export const CITATION_BORDER_ALPHA = 0.2;
export const CITATION_BLUR = 10;
/** `theme.shadows[4]`, in dark mode only. */
export const CITATION_ELEVATION_DARK = 4;

/** `bordered` and `citation` round twice the theme's radius. */
export const CARD_RADIUS_MULTIPLE = 2;

/** The quote mark in the top-left corner of `bordered` and `citation`. */
export const QUOTE_MARK_SIZE = 32;
export const QUOTE_MARK_OPACITY = 0.3;

/**
 * The author and source under the quote, right-aligned. The author is the
 * quote's ink at 0.8; the source is the theme's `text.secondary`, with no
 * opacity on top (0.7 inside the 0.8 measured 3.77:1 at 12px).
 */
export const AUTHOR_OPACITY = 0.8;
export const AUTHOR_FONT_SIZE = 14;
export const AUTHOR_FONT_WEIGHT = 600;
export const SOURCE_FONT_SIZE = 12;
/** MUI's `body1` line height, which the author and source `Typography` keep. */
export const CITATION_LINE_HEIGHT = 1.5;
