/**
 * The stack ladder's numbers, with no renderer behind them: the native stack
 * (`modal-stack.core`) and a native resolver (`layout/Box`'s
 * `zIndex="stackedOverlay"`) read them too, so they cannot sit next to
 * `./layers.ts`'s MUI theme type. `./layers.ts` re-exports and explains them.
 */

/** The z-index `StackedModal` gives the FIRST panel in a stack. */
export const MODAL_STACK_BASE_Z_INDEX = 1300;

/** How much higher each panel stacked on top of another one sits. */
export const MODAL_STACK_Z_INDEX_STEP = 10;

/**
 * How many stacked panels a portalled overlay is guaranteed to clear.
 *
 * Ten rather than a number derived from the deepest stack anyone has built,
 * because there is nothing to derive it from: a theme is resolved once, at paint
 * time, and knows nothing about how many sheets happen to be open. So the
 * headroom is a constant, and this is the depth it buys.
 */
export const STACKED_OVERLAY_CLEARED_LEVELS = 10;

/** The constant added to `zIndex.modal` to clear that many panels — 100. */
export const STACKED_OVERLAY_HEADROOM =
  MODAL_STACK_Z_INDEX_STEP * STACKED_OVERLAY_CLEARED_LEVELS;
