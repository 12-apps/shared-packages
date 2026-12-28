import type { ModalBorderRadius, ModalSize } from './Modal.base';

/**
 * THE MODAL'S NUMBERS, READ BY BOTH RENDERERS.
 *
 * The web turns the px into `rem` (`Modal.styles.ts`) and states the fractions
 * as `vw`/`vh`/`%`; React Native has neither, so the native panel takes the
 * same percentages of the window's size (`Modal.look.native.ts`).
 */

/** The panel's width for each size, in px; every one is capped at 90% of the window. */
export const MODAL_WIDTH_PX: Record<ModalSize, number> = { xs: 320, sm: 480, md: 640, lg: 800, xl: 960 };

/** The cap on the panel's width, in percent of the window: the web's `90vw`. */
export const MODAL_MAX_WIDTH_PERCENT = 90;

/** The corner radius for each name, in spacing units (`theme.spacing(n)`). */
export const MODAL_RADIUS_UNITS: Record<ModalBorderRadius, number> = { none: 0, sm: 0.5, md: 1, lg: 2, xl: 3 };

/**
 * Where the panel sits, in percent of the window. `center` is centred on both
 * axes and at most 90% of the window tall; `top` and `bottom` stand 10% in from
 * their edge and are at most 80% tall.
 */
export const MODAL_PLACEMENT = {
  centerMaxHeightPercent: 90,
  edgeMaxHeightPercent: 80,
  edgeOffsetPercent: 10,
} as const;

/** The scrim behind the panel: half black, or a fifth of it for glass, over an 8px blur (web only). */
export const MODAL_BACKDROP = { alpha: { plain: 0.5, glass: 0.2 }, glassBlurPx: 8 } as const;

/** The 1px hairline the glass surface draws. */
export const MODAL_BORDER_WIDTH = 1;

/**
 * `glass`: a 0.1 wash of the paper behind a 20px blur (web only), inside a
 * primary hairline. React Native has no backdrop blur, so a 0.1 wash would let
 * the page read through the text (0.94 still dropped a button under 4.5:1):
 * native paints the paper opaque, at `nativeFillAlpha`, which hides it.
 */
export const MODAL_GLASS = {
  backgroundAlpha: 0.1,
  nativeFillAlpha: 1,
  blurPx: 20,
  borderAlpha: 0.2,
  shadow: { offsetY: 8, blurRadius: 32, alpha: 0.1 },
} as const;

/** `gradient`: a faint primary-into-secondary wash at 135°, over a 10px blur (web only). */
export const MODAL_GRADIENT = { angleDeg: 135, stopAlpha: 0.1, blurPx: 10 } as const;

/** `glow`: a 40px halo of the primary hue. */
export const MODAL_GLOW = { blurRadius: 40, alpha: 0.3 } as const;

/** `pulse`: a ring of the primary hue that grows 20px out of the panel and fades, every two seconds. */
export const MODAL_PULSE = { alpha: 0.3, durationMs: 2000, spread: 20, fadeAt: 0.7 } as const;

/** The elevation the plain panel rests at, MUI's `theme.shadows[8]`. */
export const MODAL_ELEVATION = 8;

/** The web's enter and leave transition, in ms. */
export const MODAL_TRANSITION_MS = 500;

/** `ModalContent`'s inset when `padding` is left out, in spacing units. */
export const MODAL_CONTENT_PADDING_UNITS = 3;
