import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';

/**
 * The numbers both `Breadcrumbs` renderers draw with. Spacings and radii are in
 * `theme.spacing` units, everything else in px.
 */

/** `sm` and `lg` have their own step; `xs` draws as `md`, and `xl` as `md` too, as the web always has. */
const step = (size: string | undefined, sm: number, md: number, lg: number): number =>
  size === 'sm' ? sm : size === 'lg' ? lg : md;

export const barPaddingY = (size: string | undefined): number => step(size, 0.75, 1, 1.5);
export const BAR_PADDING_X = 2;
export const BAR_RADIUS = { default: 1, glass: 2, elevated: 1.5, outlined: 1 } as const;

/** The glass bar: how see-through it is, and its shadow per step of `elevation`. */
export const BAR_GLASS = {
  alpha: 0.7,
  hoverAlpha: 0.85,
  offsetPerStep: 4,
  blurPerStep: 8,
  shadow: { light: 0.08, dark: 0.3 },
  hoverShadow: { light: 0.12, dark: 0.4 },
  highlight: { light: 0.8, dark: 0.1 },
} as const;

/** `theme.shadows[elevation]`, for the renderer whose theme has no shadows. */
export const BAR_SHADOWS = {
  0: undefined,
  1: ELEVATION_SHADOWS[1],
  2: ELEVATION_SHADOWS[2],
  3: ELEVATION_SHADOWS[3],
  4: ELEVATION_SHADOWS[4],
  5: ELEVATION_SHADOWS[5],
} as const;

/** The room between the lines of a trail that wraps, below `sm`. */
export const LIST_GAP_NARROW = 0.5;

export const separatorGap = (size: string | undefined): number => step(size, 0.5, 1, 1.5);
export const DEFAULT_SEPARATOR_PX = 12;

export const crumbFontSize = (size: string | undefined, narrow: boolean): number =>
  narrow ? step(size, 12, 14, 16) : step(size, 14, 16, 18);

export const CRUMB_BOX = {
  gap: 0.5,
  radius: 0.75,
  wide: { x: 0.75, y: 0.5 },
  narrow: { x: 0.5, y: 0.375 },
} as const;
/** How much of the primary a crumb lays under its word under a pointer, on a glass bar, and under a press. */
export const CRUMB_WASH = { hover: 0.08, glass: 0.1, pressed: 0.12 } as const;
export const CRUMB_FOCUS = { width: 2, offset: 2, washAlpha: 0.04 } as const;

/** How opaque the paper of the collapsed crumbs' list is. */
export const MENU_GLASS_ALPHA = 0.95;

export const ACTIVE_CRUMB = { weight: 600 } as const;
/** The current crumb on glass: a primary wash fading from one alpha to the other, inside a hairline. */
export const CRUMB_GLASS = { from: 0.1, to: 0.05, border: 0.2 } as const;

/** A finger's target on a device: the press area reaches this round a shorter crumb. */
export { TAP_FLOOR_PX as CRUMB_TAP_FLOOR_PX } from '../../../platform/tap-reach';
