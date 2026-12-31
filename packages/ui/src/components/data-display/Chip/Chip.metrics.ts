import type { ChipSize } from './Chip.base';
import { TAP_FLOOR_PX } from '../../../platform/tap-reach';

/**
 * THE NUMBERS BOTH `Chip` RENDERERS DRAW WITH.
 *
 * Most of them are MUI's own `Chip` geometry rather than anything this package
 * writes — the 32px pill, the 13px label, the 5px/-6px icon tuck — because the
 * web half hands the drawing to `MuiChip` and the native half has to draw it.
 * Restated here once, read by both, so the two cannot disagree about a chip's
 * height. What THIS package adds (`Chip.styles.tsx`'s hover lift, its shadow
 * and its transition) is at the bottom, and the web derives its CSS from it.
 */

/** MUI draws two chip sizes; ours are the house abbreviations for them. */
export type ChipMuiSize = 'small' | 'medium';

export const chipMuiSize = (size: ChipSize): ChipMuiSize =>
  size === 'xs' || size === 'sm' ? 'small' : 'medium';

export interface ChipSizeMetrics {
  height: number;
  /** The label's own side padding, filled and outlined (outlined is 1px tighter). */
  labelPadding: number;
  labelPaddingOutlined: number;
  /** The leading icon's box, and how far it tucks under the label. */
  iconSize: number;
  iconMarginLeft: number;
  iconMarginLeftOutlined: number;
  iconMarginRight: number;
  /** The avatar's round box and the type inside it. */
  avatarSize: number;
  avatarFontSize: number;
  avatarMarginLeft: number;
  avatarMarginLeftOutlined: number;
  avatarMarginRight: number;
  /** The delete glyph's box and its own tuck. */
  deleteSize: number;
  deleteMarginLeft: number;
  deleteMarginRight: number;
  deleteMarginRightOutlined: number;
}

export const CHIP_SIZES: Record<ChipMuiSize, ChipSizeMetrics> = {
  medium: {
    height: 32,
    labelPadding: 12,
    labelPaddingOutlined: 11,
    iconSize: 24,
    iconMarginLeft: 5,
    iconMarginLeftOutlined: 4,
    iconMarginRight: -6,
    avatarSize: 24,
    avatarFontSize: 12,
    avatarMarginLeft: 5,
    avatarMarginLeftOutlined: 4,
    avatarMarginRight: -6,
    deleteSize: 22,
    deleteMarginLeft: -6,
    deleteMarginRight: 5,
    deleteMarginRightOutlined: 5,
  },
  small: {
    height: 24,
    labelPadding: 8,
    labelPaddingOutlined: 7,
    iconSize: 18,
    iconMarginLeft: 4,
    iconMarginLeftOutlined: 2,
    iconMarginRight: -4,
    avatarSize: 18,
    avatarFontSize: 10,
    avatarMarginLeft: 4,
    avatarMarginLeftOutlined: 2,
    avatarMarginRight: -4,
    deleteSize: 16,
    deleteMarginLeft: -4,
    deleteMarginRight: 4,
    deleteMarginRightOutlined: 3,
  },
};

/** MUI's `borderRadius: 32 / 2` — a pill at either height, since the box clamps it. */
export const CHIP_RADIUS = 16;
/** The label's type, in px. MUI sets it on the root and the small size keeps it. */
export const CHIP_FONT_SIZE = 13;
/** The label's weight under `weight`, the same numbers `Text` draws `bold` and `extrabold` at. */
export const CHIP_LABEL_WEIGHTS = { bold: 700, extrabold: 800 } as const;

/**
 * `inline`, in design px: the gap from the word before the pill, how far the
 * pill sits raised off the line's baseline, its side padding (the label has
 * none of its own), an outlined inline chip's border, and a radius any height
 * rounds to a pill.
 */
export const CHIP_INLINE = { gap: 10, raise: 4, paddingX: 12, borderWidth: 2, radius: 999 } as const;
/** MUI's `palette.action.disabledOpacity`. */
export const CHIP_DISABLED_OPACITY = 0.38;
/** An outlined chip's hairline: the hue at 0.7, or the grey ramp for `neutral`. */
export const OUTLINED_BORDER_ALPHA = 0.7;
/** The delete glyph over an unaccented chip, and over a coloured one. */
export const DELETE_ICON_ALPHA = 0.26;
export const DELETE_ICON_ON_COLOR_ALPHA = 0.7;
/** MUI's `action.hoverOpacity`, the wash a clickable outlined chip takes. */
export const OUTLINED_HOVER_ALPHA = 0.04;

/* ── What this package adds on top of MUI's chip ──────────────────────────── */

/** The lift a clickable chip takes on hover, and the shadow under it. */
export const HOVER_LIFT_PX = 1;
export const HOVER_SHADOW = { offsetY: 4, blur: 12, alphaLight: 0.15, alphaDark: 0.3 } as const;
export const CHIP_TRANSITION_MS = 200;
export const CHIP_TRANSITION_EASING = 'cubic-bezier(0.4, 0, 0.2, 1)';
/**
 * What the transition animates: the state grounds and inks, and the hover lift.
 * Never `outline`, its offset or `box-shadow`, which carry the focus ring and its
 * halo: a keyboard user sees the ring at once (FUT-9291).
 */
export const CHIP_TRANSITION_PROPERTIES = ['background-color', 'border-color', 'color', 'transform'] as const;

/** A soft chip's ground: the colour at this alpha over the page. */
export const SOFT_GROUND_ALPHA = 0.14;
/** A soft chip's hover ground. */
export const SOFT_HOVER_ALPHA = 0.22;
/**
 * How much a light-mode soft WARNING ink darkens its `dark` step (FUT-4464). With
 * the default theme, `warning.dark` (#e65100) on its 14% tint is 3.25:1; darkened
 * by 0.2 it is 4.77:1. The other five colours clear 4.5:1 on `dark` as it is.
 */
export const SOFT_WARNING_LIGHT_DARKEN = 0.2;
/** A soft chip's keyboard-focus ring, in design px (read through `rem`). */
export const SOFT_FOCUS_RING = { width: 2, offset: 2 } as const;

/**
 * The delete control's hit area, in px: the 40px touch-target floor the rest of
 * the library holds (`field-height.core.ts`). The glyph stays 16/22px; an
 * invisible square centred on it takes the tap, so the chip's box is unchanged.
 */
export const CHIP_DELETE_TARGET_PX = TAP_FLOOR_PX;

/** `tapFloor`'s least height for an acting chip, in design px: the same 40px floor. */
export { TAP_FLOOR_PX as CHIP_TAP_FLOOR_PX } from '../../../platform/tap-reach';

/**
 * The two-tone keyboard-focus ring, in design px: an ink (`text.primary`) outline
 * `width` wide, `offset` off the box, inside a page-surface (`background.paper`)
 * halo reaching `halo` out, the Carousel's ring. The ink sits on the halo, so it
 * clears 3:1 on any ground, light or dark. A clickable chip draws it round its
 * pill (FUT-9291), the delete control round its glyph (FUT-6468).
 */
export const CHIP_FOCUS_RING = { width: 2, offset: 2, halo: 6 } as const;

/** The ring `:focus-visible` draws round the delete control, a tab stop of its own. */
export const CHIP_DELETE_FOCUS_RING = CHIP_FOCUS_RING;

/** Over and under a `wrapLabel` label, so its first and last lines stay off the pill's edge. */
export const CHIP_WRAP_PADDING_Y = 2;
