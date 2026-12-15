import { MODAL_STACK_Z_INDEX_STEP } from '../../../tokens/layers.core';

/**
 * How far above `stackedOverlayZIndex` the web layer sits: one more stack
 * step, so it clears the stack's own portalled overlays (a menu a panel
 * opened) as well as every panel.
 */
export const TOP_LAYER_ABOVE_STACKED_OVERLAY = MODAL_STACK_Z_INDEX_STEP;
