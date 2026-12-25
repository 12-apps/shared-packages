import { TAP_FLOOR_PX } from '../../../platform/tap-reach';
import type { SizeValue } from '../../../tokens/vocabulary';

/**
 * THE NUMBERS BOTH `Code` RENDERERS DRAW WITH, in px.
 *
 * `Code.tsx` derives its rem from these (`rem()` / `rems()` in the theme) and
 * `Code.native.tsx` draws them as they are; the line height stays a ratio,
 * which the native side multiplies out.
 */
export interface CodeStep {
  fontSize: number;
  /** Vertical, then horizontal. */
  padding: readonly [number, number];
}

/**
 * Four steps, not five: `xl` has none on either renderer, so the web inherits
 * the type around it with no padding — see `NATIVE-NOTES.md` for the native side.
 */
export type CodeSize = Exclude<SizeValue, 'xl'>;

export const INLINE_SIZES: Record<CodeSize, CodeStep> = {
  xs: { fontSize: 12, padding: [2, 4] },
  sm: { fontSize: 13, padding: [3, 6] },
  md: { fontSize: 14, padding: [4, 8] },
  lg: { fontSize: 16, padding: [6, 12] },
};

export const BLOCK_SIZES: Record<CodeSize, CodeStep> = {
  xs: { fontSize: 12, padding: [8, 12] },
  sm: { fontSize: 13, padding: [12, 16] },
  md: { fontSize: 14, padding: [16, 20] },
  lg: { fontSize: 16, padding: [20, 24] },
};

export const CODE_LINE_HEIGHT = 1.5;

/**
 * `inline`: the primary hue's wash and hairline. The ink is `primary.dark` in
 * light mode (`primary.main` on the wash measured 4.04:1, under AA's 4.5:1)
 * and `primary.main` in dark mode.
 */
export const INLINE_WASH_ALPHA = 0.08;
export const INLINE_BORDER_ALPHA = 0.12;

/** `block`: the neutral ground, and the divider's hairline every variant shares. */
export const BLOCK_GROUND_ALPHA = 0.95;
export const BLOCK_BORDER_ALPHA = 0.2;

/** `highlight`: primary to secondary at 10%, a primary hairline and a 4px primary rule. */
export const HIGHLIGHT_WASH_ALPHA = 0.1;
export const HIGHLIGHT_BORDER_ALPHA = 0.2;
export const HIGHLIGHT_RULE_WIDTH = 4;

/**
 * The copy button: the shared tap floor (40px) as its touch target, holding the
 * same 16px glyph. A copyable block is at least the button plus a spacing unit
 * above and below it tall, so a one-line `xs` or `sm` block does not clip it.
 */
export const COPY_BUTTON_SIZE = TAP_FLOOR_PX;
/** The button's inset from the block's right edge: one spacing unit (`spacing(1)`). */
export const COPY_BUTTON_INSET = 8;
/** The gap between a line's end and the button. */
export const COPY_BUTTON_GAP = 12;
/**
 * Room on the right of a copyable block for the button: its inset, the button
 * and the gap (8 + 40 + 12 = 60 today), so a long line never runs under the
 * button when the floor moves.
 */
export const COPYABLE_PADDING_RIGHT = COPY_BUTTON_INSET + COPY_BUTTON_SIZE + COPY_BUTTON_GAP;
export const COPY_ICON_SIZE = 16;
/** How long the button reads "copied" after a copy, in ms. */
export const COPIED_FLASH_MS = 2000;

/** The language badge. */
export const LANGUAGE_FONT_SIZE = 12;
export const LANGUAGE_FONT_WEIGHT = 500;
export const LANGUAGE_INK_ALPHA = 0.6;
export const LANGUAGE_PADDING: readonly [number, number] = [2, 8];

/** The badge and button's ground in dark mode, and their hairline. */
export const CHIP_PAPER_ALPHA_DARK = 0.8;
export const CHIP_BORDER_ALPHA = 0.2;
export const CHIP_BLUR = 8;
/** The copy button's dark ground under the pointer (pressed, on a device). */
export const CHIP_HOVER_PAPER_ALPHA_DARK = 0.9;

/**
 * How far a labelled block's first line starts below the top, minus the theme's
 * 2 spacing units: the badge's own height (its type at the block's line height,
 * its padding and its border, each twice).
 */
export const LANGUAGE_CLEARANCE = LANGUAGE_FONT_SIZE * CODE_LINE_HEIGHT + LANGUAGE_PADDING[0] * 2 + 2;

/**
 * The line-number gutter: at least three digits wide, one em from the code, in
 * the theme's `text.secondary` (a 0.5 opacity on the code's ink measured 3.15:1).
 */
export const GUTTER_MIN_WIDTH_EM = 3;
export const GUTTER_GAP_EM = 1;
