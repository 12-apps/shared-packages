import type { AppFrameBreakpoint, AppFrameSpacing } from './AppFrame.base';

// AppFrame's numbers: spacing units, and px the web reads through the type
// scale and native as dp.

/** The page gutter: 16px on a phone, 24px from `md` up, at the default 8px unit. */
export const APP_FRAME_GUTTER: AppFrameSpacing = { xs: 2, md: 3 };

/** MUI's default breakpoints in px, for the renderer that has no media query. */
export const APP_FRAME_BREAKPOINTS: Record<AppFrameBreakpoint, number> = { xs: 0, sm: 600, md: 900, lg: 1200, xl: 1536 };

/**
 * THE NARROWEST PHONES (`xxs`, below 375px): the shell's chrome a size smaller,
 * and only there. The bars' targets stay at 40px or more; what shrinks is the
 * glyphs, the padding and the raised action's lift.
 */
export const APP_FRAME_XXS = {
  /** The widest viewport that still gets the small chrome, px. */
  maxWidth: 374,
  /** The bottom bar's height, px: 52 labelled, 44 folded to icons. */
  barHeight: 52,
  compactBarHeight: 44,
  /** The bar's glyphs, px. */
  barGlyph: 20,
  /** The raised action: its size, its lift above the bar and its glyph, px. */
  raisedSize: 44,
  raisedLift: -14,
  raisedGlyph: 24,
  /** The top bar's gap and padding, and its groups' gaps, in spacing units. */
  headerGap: 0.75,
  headerPx: 1.5,
  headerPy: 1,
  headerGroupGap: 0.75,
  headerLastGroupGap: 0.25,
} as const;

/** The layer the bottom bar stands on, over the page's own stacked content (a sticky footer is 1). */
export const APP_FRAME_BAR_LAYER = 2;

