import { HEADER_CONTROL } from '../HeaderButton.metrics';

/**
 * The web HeaderButton's height at the story runner's 1280px viewport, with its label
 * shown (md and up): the header-control token's 44. Below md it shows only its icon
 * and measures 40, a known divergence (FUT-8746). The native renderer reads
 * `header-button-wide-height.native.ts` instead.
 */
export const HEADER_BUTTON_WIDE_HEIGHT: number = HEADER_CONTROL.size;
