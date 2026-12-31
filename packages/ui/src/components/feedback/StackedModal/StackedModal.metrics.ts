import type { ModalPanelRole, PanelFullFrom, PanelMaxWidth, PanelSize, PanelWidth } from './StackedModal.types';
import { tapReach } from '../../../platform/tap-reach';

/**
 * THE PANEL'S NUMBERS, FOR THE NATIVE RENDERER.
 *
 * The web states these as media queries in `StackedModal.styles.ts`; React
 * Native has no media query and no `vw`, so the native panel asks the WINDOW
 * width and gets the same answer in px. MUI's default breakpoints, which the
 * web's queries read: `sm` 600, `lg` 1200, `xl` 1536.
 */

/** Below this window width the panel takes the whole screen (the web's `down('sm')`). */
export const STACKED_MODAL_PHONE_BELOW_PX = 600;

const LG_PX = 1200;
const XL_PX = 1536;
/** The web's ultra-wide step, `theme.breakpoints.up(2200)`. */
const ULTRA_WIDE_PX = 2200;

/** The breakpoint widths a `maxWidth` caps the panel at (the web's `MAX_WIDTH_PX`). */
export const STACKED_MODAL_MAX_WIDTH_PX: Record<Exclude<PanelMaxWidth, false>, number> = {
  xs: 444,
  sm: 600,
  md: 960,
  lg: 1280,
  xl: 1920,
};

/** The pinned bars (phone actions, a footer): 16px in, a hairline above. */
export const STACKED_MODAL_BAR_PADDING_UNITS = 2;
/** The header bar's row: the web's `DialogTitle` at its 64px minimum. */
export const STACKED_MODAL_HEADER_MIN_HEIGHT = 64;
/** The back and close glyphs, MUI's small `IconButton` (20px glyph, 5px in). */
export const STACKED_MODAL_ICON = { size: 20, padding: 5 } as const;
/** The least press area of a header glyph on native, in px: the 40px touch floor. */
export { TAP_FLOOR_PX as STACKED_MODAL_TAP_FLOOR_PX } from '../../../platform/tap-reach';
/** How far the 30px glyph's press area reaches past it on each side to meet that floor. */
export const STACKED_MODAL_ICON_HIT_SLOP = tapReach(STACKED_MODAL_ICON.size + 2 * STACKED_MODAL_ICON.padding);
/** The loading spinner, the web's 40px `CircularProgress`. */
export const STACKED_MODAL_SPINNER_PX = 40;

/** The top panel's share of the window for each size, widest step first. */
const SHARES: Record<PanelSize, ReadonlyArray<readonly [fromPx: number, share: number]>> = {
  default: [
    [ULTRA_WIDE_PX, 0.4],
    [LG_PX, 0.6],
    [STACKED_MODAL_PHONE_BELOW_PX, 0.8],
  ],
  wide: [
    [ULTRA_WIDE_PX, 0.6],
    [XL_PX, 0.75],
    [STACKED_MODAL_PHONE_BELOW_PX, 0.9],
  ],
};

/**
 * A `PanelWidth.share` (`'72vw'`, `'60%'`) as a fraction of the window. A share
 * in any other unit has no window to resolve against here, so it is the whole
 * window and the `maxPx` cap decides.
 */
export function shareFraction(share: string): number {
  const match = /^\s*(\d+(?:\.\d+)?)\s*(vw|%)\s*$/.exec(share);
  return match ? Number(match[1]) / 100 : 1;
}

export interface PanelWidthArgs {
  role: ModalPanelRole;
  size?: PanelSize;
  maxWidth?: PanelMaxWidth;
  panelWidth?: PanelWidth | PanelFullFrom;
  fullScreen?: boolean;
  /** The window's height, which `fullFrom` reads beside its width. */
  windowHeight?: number;
}

const fillsFrom = (windowWidth: number, windowHeight: number, width?: PanelWidth | PanelFullFrom): boolean =>
  width?.fullFrom !== undefined && windowWidth >= width.fullFrom.widthPx && windowHeight >= width.fullFrom.heightPx;

function exactWidthPx(windowWidth: number, { share, maxPx, fullBelowPx = 0 }: PanelWidth): number {
  return windowWidth < fullBelowPx ? windowWidth : Math.min(windowWidth * shareFraction(share), maxPx);
}

function sizedWidthPx(windowWidth: number, { size = 'default', maxWidth }: PanelWidthArgs): number {
  const step = SHARES[size].find(([fromPx]) => windowWidth >= fromPx);
  const width = windowWidth * (step ? step[1] : 1);
  return maxWidth ? Math.min(width, STACKED_MODAL_MAX_WIDTH_PX[maxWidth]) : width;
}

/**
 * The panel's width in px for a window `windowWidth` wide — what the web's
 * media queries settle at. A receding (`secondary`) panel expands to the whole
 * window behind the top one, as the web's `expandModal` keyframes end.
 */
export function stackedPanelWidthPx(windowWidth: number, args: PanelWidthArgs): number {
  const { role, panelWidth, fullScreen, windowHeight = 0 } = args;
  if (fullScreen || role !== 'primary' || windowWidth < STACKED_MODAL_PHONE_BELOW_PX) return windowWidth;
  if (fillsFrom(windowWidth, windowHeight, panelWidth)) return windowWidth;
  if (panelWidth && 'share' in panelWidth) return exactWidthPx(windowWidth, panelWidth);
  return sizedWidthPx(windowWidth, args);
}
