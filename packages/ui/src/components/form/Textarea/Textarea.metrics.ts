import type { SizeValue } from '../../../tokens/vocabulary';

/**
 * THE NUMBERS BOTH `Textarea` RENDERERS DRAW WITH.
 *
 * `Textarea.tsx` (web) turns the px into the rem it has always emitted;
 * `Textarea.look.native.ts` uses them as they are.
 */
export interface TextareaStep {
  /** The inset above and below the text. */
  vertical: number;
  horizontal: number;
  fontSize: number;
}

export const TEXTAREA_SIZES: Record<SizeValue, TextareaStep> = {
  xs: { vertical: 6, horizontal: 8, fontSize: 12 },
  sm: { vertical: 8, horizontal: 10, fontSize: 14 },
  md: { vertical: 10, horizontal: 12, fontSize: 16 },
  lg: { vertical: 12, horizontal: 14, fontSize: 18 },
  xl: { vertical: 14, horizontal: 16, fontSize: 20 },
};

/**
 * The line each size is set on, for the renderer that has to name one.
 *
 * The web declares no `line-height`, so the browser uses the font's own. These
 * are that line for MUI's Roboto (2400 / 2048 of the font size), rounded to a
 * whole pixel as the browser rounds it: a native row has to be a number before
 * any text is measured, because the box opens at `minRows` of them.
 */
export const TEXTAREA_LINE_HEIGHT: Record<SizeValue, number> = {
  xs: 14,
  sm: 16,
  md: 19,
  lg: 21,
  xl: 23,
};

/** Four lines of its own text, whatever the variant or size (FUT-3534). */
export const TEXTAREA_MIN_ROWS = 4;

/** The placeholder's opacity over `text.secondary`. */
export const TEXTAREA_PLACEHOLDER_OPACITY = 0.7;

/** The soft ring outside a focused box's own two pixels. */
export const TEXTAREA_FOCUS_RING = { width: 3, alpha: 0.1 } as const;

/** The label's weight, and the gap (in spacing units) between it, the box and the helper text. */
export const TEXTAREA_LABEL = { fontWeight: 500, gap: 1 } as const;
