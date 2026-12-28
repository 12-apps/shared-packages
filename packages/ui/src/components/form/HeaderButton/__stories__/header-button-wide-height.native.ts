import { HEADER_BUTTON_MIN_TAP } from '../HeaderButton.metrics';

/**
 * The native HeaderButton's height at the story runner's 1280px viewport: its 40 tap
 * floor, where the header-control token says 44 above `xxs`. This is a known divergence
 * (FUT-8746), pinned here as rendered and left unchanged. The web renderer reads
 * `header-button-wide-height.ts`.
 */
export const HEADER_BUTTON_WIDE_HEIGHT: number = HEADER_BUTTON_MIN_TAP;
