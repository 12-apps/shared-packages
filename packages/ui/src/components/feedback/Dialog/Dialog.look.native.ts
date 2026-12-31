import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import type { DialogBorderRadius, DialogShape, DialogSize } from './Dialog.base';
import {
  DIALOG_BACKDROP,
  DIALOG_BORDER_WIDTH,
  DIALOG_GLASS,
  DIALOG_GLOW,
  DIALOG_MARGIN_UNITS,
  DIALOG_MAX_WIDTH,
  DIALOG_PAPER_SHADOW,
  DIALOG_RADIUS_UNITS,
  DIALOG_SHEET,
} from './Dialog.metrics';
import { alpha } from '../../../tokens/color';
import { BLACK, halo } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';

/**
 * WHAT THE NATIVE `Dialog` PAINTS — the arithmetic, with no JSX in sight.
 *
 * `variantStylesOf` builds one `sx` by spreading base, then the decorations
 * (`glow`, `pulse`), then the variant's own surface; whichever wrote a property
 * last wins. The composition here spreads the SAME things in the SAME order, so
 * `glow` survives on a `default` paper (whose surface declares no shadow) and is
 * buried by a `glass` one, on both renderers.
 */

/** The named radius as a length. */
export function dialogRadius(theme: UiTheme, radius: DialogBorderRadius): number {
  return theme.spacing(DIALOG_RADIUS_UNITS[radius] ?? DIALOG_RADIUS_UNITS.lg);
}

/** The scrim behind the paper: half-black, or a fifth of it for `glass`. */
export function dialogBackdrop(glass: boolean): ViewStyle {
  return {
    backgroundColor: alpha(BLACK, glass ? DIALOG_BACKDROP.alpha.glass : DIALOG_BACKDROP.alpha.plain),
  };
}

/** The glass surface, shared by `variant="glass"` and the `glass` flag. */
function glassSurface(theme: UiTheme): ViewStyle {
  return {
    backgroundColor: alpha(theme.palette.background.paper, DIALOG_GLASS.backgroundAlpha),
    borderWidth: DIALOG_BORDER_WIDTH,
    borderStyle: 'solid',
    borderColor: alpha(theme.palette.primary.main, DIALOG_GLASS.borderAlpha),
  };
}

export interface DialogLookArgs {
  /** The shape drawn: a `side-panel` arrives here already resolved by width. */
  variant: DialogShape;
  size: DialogSize;
  borderRadius: DialogBorderRadius;
  glass: boolean;
  glow: boolean;
  pulse: boolean;
  /** The window is below `sm`, where `bottom-sheet` is flush (FUT-4807). */
  phone?: boolean;
  /**
   * The bottom safe area a flush `bottom-sheet` pads inside its paper, in dp.
   * Undefined names no padding at all, which leaves the caller's own.
   */
  safeBottom?: number;
}

export interface DialogLook {
  /** Where the paper sits inside the modal, and how far in from the edges. */
  overlay: ViewStyle;
  paper: ViewStyle;
  /** The paper's corner radius, for the pulse ring to follow. */
  radius: number;
  /** The paper's bottom corners are square, and so are the ring's. */
  squareFoot: boolean;
  /** A placement's columns: the style around each named child, at every width, so none remounts. */
  columns?: Record<'media' | 'content' | 'close', ViewStyle>;
  /** The footer is folded away. */
  footerHidden?: boolean;
}

/** The centred paper of `default` and `glass`, before the variant paints over it. */
function centredOverlay(theme: UiTheme): ViewStyle {
  return {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    // The web gives the PAPER `margin: theme.spacing(2)`; an inset on the
    // overlay is the same gap and leaves the paper free to be `100%` wide.
    padding: theme.spacing(DIALOG_MARGIN_UNITS),
  };
}

/**
 * Edge to edge at the foot of the screen, rounded at the top only. No top
 * corner is named: a named one would beat a caller's `borderRadius` shorthand,
 * so the top takes the base `borderRadius`.
 */
const FLUSH_PAPER: ViewStyle = {
  borderBottomLeftRadius: 0,
  borderBottomRightRadius: 0,
  width: '100%',
  maxWidth: undefined,
  maxHeight: '100%',
};

/** Every style key that pads a view's bottom edge. */
const BOTTOM_PADDING_KEYS = ['padding', 'paddingVertical', 'paddingBottom', 'paddingBlock', 'paddingBlockEnd'] as const;

/** Whether the caller's style pads the bottom itself, so no safe area is added, as on the web. */
export function padsBottom(style: StyleProp<ViewStyle>): boolean {
  const flat: ViewStyle = StyleSheet.flatten(style) ?? {};
  return BOTTOM_PADDING_KEYS.some((key) => flat[key] !== undefined);
}

/** Whether this shape stands on the screen's foot with square bottom corners. */
function hasSquareFoot(variant: DialogShape, phone: boolean): boolean {
  return variant === 'sheet' || isFlushBottomSheet(variant, phone);
}

function isFlushBottomSheet(variant: DialogShape, phone: boolean): boolean {
  return variant === 'bottom-sheet' && phone;
}

function variantPaper(theme: UiTheme, a: DialogLookArgs, radius: number): ViewStyle {
  switch (a.variant) {
    case 'glass':
      return {
        ...glassSurface(theme),
        boxShadow: [
          {
            offsetX: 0,
            offsetY: DIALOG_GLASS.shadow.offsetY,
            blurRadius: DIALOG_GLASS.shadow.blurRadius,
            spreadDistance: 0,
            color: alpha(BLACK, DIALOG_GLASS.shadow.alpha),
          },
        ],
      };
    case 'fullscreen':
      return { borderRadius: 0, width: '100%', height: '100%', maxWidth: undefined };
    case 'drawer':
      return {
        // SQUARE, because that is what the web paints. Two things have to fail
        // for a drawer to have a corner there and both do: the `sx` builds
        // `${radius}px 0 0 ${radius}px` out of `theme.spacing()`, which already
        // returns a px string, so the declaration reads `16pxpx 0 0 16pxpx` and
        // the browser drops it; and that `sx` lands on a plain `Box` INSIDE the
        // Drawer, whose own Paper MUI renders with `square: true`. Nothing is
        // left to round the corners. See NATIVE-NOTES.md.
        borderRadius: 0,
        width: DIALOG_MAX_WIDTH[a.size] ?? DIALOG_MAX_WIDTH.md,
        maxWidth: '100%',
        height: '100%',
        maxHeight: undefined,
      };
    case 'sheet':
      // The overlay keeps the gap above.
      return FLUSH_PAPER;
    default: {
      const glass = a.glass ? { ...glassSurface(theme), borderRadius: radius } : {};
      return isFlushBottomSheet(a.variant, a.phone ?? false)
        ? { ...glass, ...FLUSH_PAPER, ...(a.safeBottom === undefined ? null : { paddingBottom: a.safeBottom }) }
        : glass;
    }
  }
}

/** `fullscreen` and `drawer` fill the screen, so neither is inset or centred. */
function overlayFor(theme: UiTheme, variant: DialogShape, phone: boolean): ViewStyle {
  if (variant === 'fullscreen') return { flex: 1 };
  if (variant === 'drawer') return { flex: 1, alignItems: 'flex-end' };
  // `side-panel` below 900px: at the bottom, edge to edge, a gap above it.
  if (variant === 'sheet') return { flex: 1, justifyContent: 'flex-end', paddingTop: theme.spacing(DIALOG_SHEET.topGapUnits) };
  // Flush on a phone: only the gap above stays.
  if (isFlushBottomSheet(variant, phone)) {
    return { flex: 1, alignItems: 'center', justifyContent: 'flex-end', paddingTop: theme.spacing(DIALOG_MARGIN_UNITS) };
  }
  if (variant === 'bottom-sheet') return { ...centredOverlay(theme), justifyContent: 'flex-end' };
  return centredOverlay(theme);
}

/**
 * The overlay's bottom inset while the soft keyboard covers `overlap` dp of it
 * (FUT-3021), or nothing while it covers none.
 *
 * The inset grows by exactly the overlap, on top of the margin the variant
 * already keeps, so the space the paper may fill — its `maxHeight: '100%'`, or
 * the `height: '100%'` of `fullscreen` and `drawer` — shrinks by the same
 * amount and ends where the keyboard starts. A centred paper re-centres in what
 * is left, and a body taller than that scrolls inside `DialogContent` with the
 * actions still on screen.
 */
export function dialogKeyboardLift(
  theme: UiTheme,
  variant: DialogShape,
  overlap: number,
  phone = false,
): ViewStyle | null {
  if (overlap <= 0) return null;
  const flush =
    variant === 'fullscreen' || variant === 'drawer' || variant === 'sheet' || isFlushBottomSheet(variant, phone);
  const margin = flush ? 0 : theme.spacing(DIALOG_MARGIN_UNITS);
  return { paddingBottom: margin + overlap };
}

/**
 * Everything the dialog paints, decided once per render.
 *
 * The base carries what MUI's `Paper` gives every dialog — the paper colour and
 * `shadows[24]` — because React Native has no Paper to inherit them from; a
 * `glow` or a variant shadow then overrides it exactly as the `sx` does.
 *
 * `overflow` clips the paper's children to its corners, as MUI's own
 * `overflow-y: auto` does — except under `pulse` or `glow`, which have to paint
 * OUTSIDE the paper and are clipped by the view's own overflow on a device.
 */
export function dialogLook(theme: UiTheme, a: DialogLookArgs): DialogLook {
  const radius = dialogRadius(theme, a.borderRadius);

  const base: ViewStyle = {
    position: 'relative',
    borderRadius: radius,
    backgroundColor: theme.palette.background.paper,
    boxShadow: DIALOG_PAPER_SHADOW,
    width: '100%',
    maxWidth: DIALOG_MAX_WIDTH[a.size] ?? DIALOG_MAX_WIDTH.md,
    maxHeight: '100%',
    overflow: a.pulse || a.glow ? 'visible' : 'hidden',
  };

  return {
    radius,
    squareFoot: hasSquareFoot(a.variant, a.phone ?? false),
    overlay: overlayFor(theme, a.variant, a.phone ?? false),
    paper: {
      ...base,
      ...(a.glow
        ? { boxShadow: halo(DIALOG_GLOW.blurRadius, alpha(theme.palette.primary.main, DIALOG_GLOW.alpha)) }
        : null),
      ...variantPaper(theme, a, radius),
    },
  };
}

/** The `side-panel` sheet's grip: kitchen-display's `SheetGrip`, in the same units. */
export function dialogSheetGrip(theme: UiTheme): ViewStyle {
  const { grip } = DIALOG_SHEET;
  return {
    alignSelf: 'center',
    width: theme.spacing(grip.widthUnits),
    height: theme.spacing(grip.heightUnits),
    borderRadius: theme.spacing(grip.radiusUnits),
    backgroundColor: theme.palette.divider,
    marginTop: theme.spacing(grip.topUnits),
    marginBottom: theme.spacing(grip.bottomUnits),
    flexShrink: 0,
  };
}
