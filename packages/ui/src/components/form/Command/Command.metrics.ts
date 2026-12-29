import type { SizeValue } from '../../../tokens/vocabulary';

/** THE NUMBERS BOTH `Command` RENDERERS DRAW WITH, in px unless a name says otherwise. */

/** The paper's width, and the type its own `children` are set in, per size. */
export const COMMAND_SIZE: Record<SizeValue, { widthPx: number; fontPx: number }> = {
  xs: { widthPx: 400, fontPx: 12 },
  sm: { widthPx: 450, fontPx: 14 },
  md: { widthPx: 500, fontPx: 16 },
  lg: { widthPx: 550, fontPx: 18 },
  xl: { widthPx: 600, fontPx: 20 },
};

export const COMMAND_GLOW = { blurRadius: 20, alpha: 0.4 } as const;

/** A ring of the colour that grows out of the paper's edge and fades by `fadeAt` of each cycle. */
export const COMMAND_PULSE = { durationMs: 2000, spread: 10, alpha: 0.4, fadeAt: 0.7 } as const;

export const COMMAND_GLASS = { fillAlpha: 0.1, blurPx: 20, borderAlpha: 0.2 } as const;

export const COMMAND_GRADIENT_ANGLE = 135;

/** The scrolling area's height when the caller names none. */
export const COMMAND_MAX_HEIGHT = 400;

/** A hairline drawn in the gradient's own ink. */
export const COMMAND_INK_HAIRLINE_ALPHA = 0.4;
