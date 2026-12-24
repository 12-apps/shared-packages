import type { TextStyle, ViewStyle } from 'react-native';

import type { ModalBorderRadius, ModalSize, ModalVariant } from './Modal.base';
import {
  MODAL_BACKDROP,
  MODAL_BORDER_WIDTH,
  MODAL_GLASS,
  MODAL_GLOW,
  MODAL_GRADIENT,
  MODAL_MAX_WIDTH_PERCENT,
  MODAL_PLACEMENT,
  MODAL_RADIUS_UNITS,
  MODAL_WIDTH_PX,
} from './Modal.metrics';
import { alpha, blend } from '../../../tokens/color';
import { cssLengthToPx } from '../../../tokens/css-units';
import { tintOf } from '../../../tokens/declared-role';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { BLACK, drop, halo } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';

/**
 * WHAT THE NATIVE `Modal` PAINTS — the arithmetic, with no JSX in sight.
 *
 * Every number comes from `Modal.metrics.ts`, which `Modal.styles.ts` reads
 * too. The web states the window fractions as `vw`/`vh`/`%`; React Native has
 * none of those for a padding or a height, so they are taken of the window's
 * size here, which is what `useWindowDimensions()` gives the component.
 */

/** The window the modal fills, and how much of its foot the soft keyboard covers. */
export interface ModalWindow {
  width: number;
  height: number;
  /** dp of the overlay the keyboard covers (`useKeyboardOverlap`), 0 when closed. */
  keyboardOverlap: number;
}

export interface ModalLookArgs {
  variant: ModalVariant;
  size: ModalSize;
  borderRadius: ModalBorderRadius;
  /** `glass` or `variant="glass"`, already folded by `isGlassModal`. */
  glass: boolean;
  gradient: boolean;
  glow: boolean;
  pulse: boolean;
}

export interface ModalLook {
  /** Where the panel sits inside the modal. */
  overlay: ViewStyle;
  panel: ViewStyle;
  /** The panel's corner radius, for the pulse ring to follow. */
  radius: number;
}

const percentOf = (length: number, percent: number): number => (length * percent) / 100;

/** The named radius as a length; `none` is a square corner. */
export function modalRadius(theme: UiTheme, radius: ModalBorderRadius): number {
  return theme.spacing(MODAL_RADIUS_UNITS[radius] ?? MODAL_RADIUS_UNITS.lg);
}

/** The panel's width: the size's px, never past 90% of the window (the web's `90vw`). */
export function modalWidth(size: ModalSize, windowWidth: number): number {
  return Math.min(MODAL_WIDTH_PX[size] ?? MODAL_WIDTH_PX.md, percentOf(windowWidth, MODAL_MAX_WIDTH_PERCENT));
}

/** The scrim behind the panel: half black, or a fifth of it for glass. */
export function modalBackdrop(glass: boolean): ViewStyle {
  return {
    backgroundColor: alpha(BLACK, glass ? MODAL_BACKDROP.alpha.glass : MODAL_BACKDROP.alpha.plain),
  };
}

/**
 * Where the panel sits, and how tall it may grow.
 *
 * `top` and `bottom` stand 10% of the window in from their edge and are at
 * most 80% of it tall; the rest are centred and at most 90% tall. While the
 * soft keyboard covers the foot of the window, the overlay's bottom inset grows
 * by exactly that overlap and the panel's ceiling shrinks with it, so a field
 * inside it stays above the keyboard and an overlong body scrolls.
 */
function placement(variant: ModalVariant, win: ModalWindow): { overlay: ViewStyle; maxHeight: number } {
  const overlap = Math.max(0, win.keyboardOverlap);
  const edgeOffset = percentOf(win.height, MODAL_PLACEMENT.edgeOffsetPercent);
  const base: ViewStyle = { flex: 1, alignItems: 'center' };

  if (variant === 'top' || variant === 'bottom') {
    const maxHeight = Math.max(
      0,
      Math.min(percentOf(win.height, MODAL_PLACEMENT.edgeMaxHeightPercent), win.height - edgeOffset - overlap),
    );
    return variant === 'top'
      ? {
          overlay: { ...base, justifyContent: 'flex-start', paddingTop: edgeOffset, paddingBottom: overlap },
          maxHeight,
        }
      : {
          overlay: { ...base, justifyContent: 'flex-end', paddingBottom: edgeOffset + overlap },
          maxHeight,
        };
  }

  return {
    overlay: { ...base, justifyContent: 'center', paddingBottom: overlap },
    maxHeight: Math.max(
      0,
      Math.min(percentOf(win.height, MODAL_PLACEMENT.centerMaxHeightPercent), win.height - overlap),
    ),
  };
}

/**
 * The surface: its fill, its hairline and the shadow that lifts it.
 *
 * The shadow is chosen in the web's order — `glow` over `glass` over the plain
 * elevation 8. `gradient` paints the first stop of the web's wash as a flat
 * fill on the paper: React Native core has no gradient (see NATIVE-NOTES.md).
 */
function surface(theme: UiTheme, a: ModalLookArgs): ViewStyle {
  const { primary, background } = theme.palette;
  const boxShadow = a.glow
    ? halo(MODAL_GLOW.blurRadius, alpha(primary.main, MODAL_GLOW.alpha))
    : a.glass
      ? drop(MODAL_GLASS.shadow.offsetY, MODAL_GLASS.shadow.blurRadius, alpha(BLACK, MODAL_GLASS.shadow.alpha))
      : ELEVATION_SHADOWS[8];

  // With no backdrop blur, a see-through wash lets the page behind read
  // through the panel's text: gradient's first stop is laid on the paper as an
  // opaque tint, and glass is the paper at `nativeFillAlpha` (opaque).
  const fill = a.gradient
    ? blend(background.paper, tintOf(primary), MODAL_GRADIENT.stopAlpha)
    : a.glass
      ? alpha(background.paper, MODAL_GLASS.nativeFillAlpha)
      : background.paper;

  return {
    backgroundColor: fill,
    boxShadow,
    ...(a.glass
      ? {
          borderWidth: MODAL_BORDER_WIDTH,
          borderStyle: 'solid',
          borderColor: alpha(primary.main, MODAL_GLASS.borderAlpha),
        }
      : null),
  };
}

/**
 * Everything the modal paints, decided once per render.
 *
 * `overflow` clips the children to the panel's corners — except under `pulse`
 * or `glow`, which paint OUTSIDE the panel and would be clipped by the view's
 * own overflow on a device.
 */
export function modalLook(theme: UiTheme, a: ModalLookArgs, win: ModalWindow): ModalLook {
  const radius = modalRadius(theme, a.borderRadius);
  const { overlay, maxHeight } = placement(a.variant, win);

  return {
    radius,
    overlay,
    panel: {
      position: 'relative',
      width: modalWidth(a.size, win.width),
      maxHeight,
      borderRadius: radius,
      overflow: a.pulse || a.glow ? 'visible' : 'hidden',
      ...surface(theme, a),
    },
  };
}

/**
 * `ModalContent`'s inset: a number is spacing units, as MUI's `p` reads it; a
 * string is a CSS length (`'16px'`, `'1rem'`), and one that does not parse
 * falls back to the default.
 */
export function modalContentPadding(theme: UiTheme, padding: number | string | undefined, fallbackUnits: number): number {
  if (typeof padding === 'number') return theme.spacing(padding);
  return cssLengthToPx(padding, theme.spacing(fallbackUnits));
}

/** Raw text inside the panel, in MUI's `body1` and the body ink, as the web's inherited font. */
export function modalTextStyle(theme: UiTheme): TextStyle {
  return { ...muiTypeStyle(theme, 'body1'), color: theme.palette.text.primary };
}
