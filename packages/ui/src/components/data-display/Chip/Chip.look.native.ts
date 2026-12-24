import type { ImageStyle, TextStyle, ViewStyle } from 'react-native';

import type { ChipColor, ChipVariant, ChipWeight } from './Chip.base';
import {
  CHIP_INLINE,
  CHIP_LABEL_WEIGHTS,
  CHIP_DISABLED_OPACITY,
  CHIP_FONT_SIZE,
  CHIP_RADIUS,
  CHIP_SIZES,
  CHIP_TAP_FLOOR_PX,
  DELETE_ICON_ALPHA,
  DELETE_ICON_ON_COLOR_ALPHA,
  OUTLINED_BORDER_ALPHA,
  OUTLINED_HOVER_ALPHA,
  type ChipMuiSize,
  type ChipSizeMetrics,
} from './Chip.metrics';
import { softPair } from './Chip.soft-ink';
import { alpha } from '../../../tokens/color';
import { tintOf } from '../../../tokens/declared-role';
import { edgeOnSurfaces, washAway } from '../../../tokens/hold-contrast';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';
import { pageAround } from '../../../tokens/page-around';
import { solidRole, wordInk } from '../../../tokens/palette-role';
import type { Ground } from '../../../tokens/surface-theme';
import type { UiTheme } from '../../../tokens/theme';

/** MUI's `action.selectedOpacity`; its hover wash adds `OUTLINED_HOVER_ALPHA` on top. */
const SELECTED_OPACITY = 0.08;

export interface ChipPaint {
  container: ViewStyle;
  /** The web's `:hover` background, which touch has no equivalent of. */
  pressed: ViewStyle;
  label: TextStyle;
  deleteColor: string;
  /** The role's fill its icon stands on; none where the chip lets the page through. */
  ground?: Ground;
}

/** `neutral` is MUI's `default`: no accent, the ink and the ramp instead. */
const isAccented = (color: ChipColor): boolean => color !== 'neutral';

/** An unaccented chip's hairline, which follows the mode rather than a hue. */
const neutralBorder = (theme: UiTheme): string => {
  const line = theme.mode === 'light' ? theme.palette.grey[400] : theme.palette.grey[700];
  return theme.heldOn ? edgeOnSurfaces(line, theme.heldOn, ABSOLUTE_INK, theme.contrast.nonText) : line;
};

/** An unaccented filled chip's wash under a finger: turned away from the label on grounds that are not the page. */
const neutralPressed = (theme: UiTheme): string => {
  const typed = { color: (pageAround(theme) ?? theme).palette.action.selected, share: SELECTED_OPACITY + OUTLINED_HOVER_ALPHA };
  const { color, share } = theme.heldOn ? washAway(theme.palette.text.primary, typed, theme, ABSOLUTE_INK) : typed;
  return alpha(color, share);
};

function filledPaint(theme: UiTheme, color: ChipColor): ChipPaint {
  if (!isAccented(color)) {
    return {
      container: { backgroundColor: theme.palette.action.selected },
      pressed: { backgroundColor: neutralPressed(theme) },
      label: { color: theme.palette.text.primary },
      deleteColor: alpha(theme.palette.text.primary, DELETE_ICON_ALPHA),
    };
  }
  const { main, contrastText: ink, hover } = solidRole(theme, theme.palette[color]);
  return {
    container: { backgroundColor: main },
    ground: { fills: [main], typed: [tintOf(theme.palette[color])] },
    pressed: { backgroundColor: hover },
    label: { color: ink },
    deleteColor: alpha(ink, DELETE_ICON_ON_COLOR_ALPHA),
  };
}

function softPaint(theme: UiTheme, color: ChipColor): ChipPaint {
  if (!isAccented(color)) {
    return {
      container: { backgroundColor: theme.palette.action.selected },
      pressed: { backgroundColor: theme.palette.action.hover },
      label: { color: theme.palette.text.secondary, fontWeight: '600' },
      deleteColor: alpha(theme.palette.text.secondary, DELETE_ICON_ALPHA),
    };
  }
  const accent = theme.palette[color];
  // The step nearest to one that reads on a 14% tint: `dark` over a light page, `light` over a dark one.
  const { ink, rest, hover } = softPair(theme, theme.mode === 'dark' ? accent.light : accent.dark, tintOf(accent));
  return {
    container: { backgroundColor: rest },
    pressed: { backgroundColor: hover },
    label: { color: ink, fontWeight: '600' },
    deleteColor: ink,
  };
}

/**
 * `dashed`: the border dashed, in the colour's `main` at full strength (a
 * `neutral` chip's `text.secondary`), 3:1 on the page as the web draws it.
 */
function outlinedPaint(theme: UiTheme, color: ChipColor, dashed: boolean): ChipPaint {
  const border: ViewStyle = { backgroundColor: 'transparent', borderWidth: 1, borderStyle: dashed ? 'dashed' : 'solid' };
  if (!isAccented(color)) {
    return {
      container: { ...border, borderColor: dashed ? theme.palette.text.secondary : neutralBorder(theme) },
      pressed: { backgroundColor: theme.palette.action.hover },
      label: { color: theme.palette.text.primary },
      deleteColor: alpha(theme.palette.text.primary, DELETE_ICON_ALPHA),
    };
  }
  const accent = theme.palette[color];
  // Back on the paper of a part inside a painted ground its label is a word there; on any other surface the role is as handed.
  const ink = theme.backOn ? wordInk(theme, accent.main) : accent.main;
  return {
    container: { ...border, borderColor: dashed ? accent.main : alpha(accent.main, OUTLINED_BORDER_ALPHA) },
    pressed: { backgroundColor: alpha(tintOf(accent), OUTLINED_HOVER_ALPHA) },
    label: { color: ink },
    deleteColor: alpha(ink, OUTLINED_BORDER_ALPHA),
  };
}

/**
 * What MUI's chip paints, as React Native styles. `selected` tints an OUTLINED
 * chip with `action.selected` — a filled one is already solid, which is what
 * `Chip.styles.tsx` decided for the web. `dashed` dashes an outlined chip's
 * border and is ignored on the other variants.
 */
export function chipPaint(
  theme: UiTheme,
  variant: ChipVariant,
  color: ChipColor,
  selected: boolean,
  dashed = false,
): ChipPaint {
  const paint =
    variant === 'outlined' ? outlinedPaint(theme, color, dashed) : variant === 'soft' ? softPaint(theme, color) : filledPaint(theme, color);
  if (variant !== 'outlined' || !selected) return paint;
  return {
    ...paint,
    container: { ...paint.container, backgroundColor: theme.palette.action.selected },
  };
}

/** `tapFloor` on native: the press area reaches {@link CHIP_TAP_FLOOR_PX} round a shorter pill; the pill is drawn as is. */
export function chipTapSlop(metrics: ChipSizeMetrics, tapFloor: boolean | undefined, clickable: boolean): number | undefined {
  // Opt-in: an unset `tapFloor` leaves the press area at the pill.
  return tapFloor === true && clickable ? Math.max(0, (CHIP_TAP_FLOOR_PX - metrics.height) / 2) : undefined;
}

/** The pill itself: MUI's height, its 16px radius, and the disabled fade. */
export function chipContainerStyle(metrics: ChipSizeMetrics, disabled: boolean): ViewStyle {
  return {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
    maxWidth: '100%',
    height: metrics.height,
    borderRadius: CHIP_RADIUS,
    ...(disabled ? { opacity: CHIP_DISABLED_OPACITY } : {}),
  };
}

/** The label: MUI's 13px, padded by the variant, clipped rather than wrapped. */
export function chipLabelStyle(
  theme: UiTheme,
  metrics: ChipSizeMetrics,
  variant: ChipVariant,
): TextStyle {
  const padding = variant === 'outlined' ? metrics.labelPaddingOutlined : metrics.labelPadding;
  return {
    fontFamily: theme.typography.fontFamily,
    fontSize: CHIP_FONT_SIZE,
    paddingLeft: padding,
    paddingRight: padding,
    flexShrink: 1,
  };
}

/** The margins MUI gives the leading slot, tucking it under the label's padding. */
export function chipLeadingSlotStyle(
  metrics: ChipSizeMetrics,
  variant: ChipVariant,
  slot: 'icon' | 'avatar',
): ViewStyle {
  const outlined = variant === 'outlined';
  const marginLeft =
    slot === 'icon'
      ? (outlined ? metrics.iconMarginLeftOutlined : metrics.iconMarginLeft)
      : (outlined ? metrics.avatarMarginLeftOutlined : metrics.avatarMarginLeft);
  return {
    marginLeft,
    marginRight: slot === 'icon' ? metrics.iconMarginRight : metrics.avatarMarginRight,
    alignItems: 'center',
    justifyContent: 'center',
  };
}

/** The delete glyph's own tuck, one pixel tighter when the chip is outlined. */
export function chipDeleteSlotStyle(metrics: ChipSizeMetrics, variant: ChipVariant): ViewStyle {
  return {
    marginLeft: metrics.deleteMarginLeft,
    marginRight:
      variant === 'outlined' ? metrics.deleteMarginRightOutlined : metrics.deleteMarginRight,
    alignItems: 'center',
    justifyContent: 'center',
  };
}

/** The round avatar box MUI draws for an `avatarSrc`. */
export function chipAvatarStyle(metrics: ChipSizeMetrics): ImageStyle {
  return {
    width: metrics.avatarSize,
    height: metrics.avatarSize,
    borderRadius: metrics.avatarSize / 2,
    overflow: 'hidden',
  };
}

export const chipMetrics = (size: ChipMuiSize): ChipSizeMetrics => CHIP_SIZES[size];

/** `weight` and `labelSize` over the label's own type; React Native wants the weight as a string. */
export function chipLabelType(weight: ChipWeight | undefined, labelSize: number | undefined): TextStyle | null {
  if (weight === undefined && labelSize === undefined) return null;
  return {
    ...(weight === undefined ? {} : { fontWeight: String(CHIP_LABEL_WEIGHTS[weight]) as TextStyle['fontWeight'] }),
    ...(labelSize === undefined ? {} : { fontSize: labelSize }),
  };
}

/**
 * `inline` on native: the pill as tall as its label, the gap before it, the
 * raise as a shift up (Yoga has no baseline to raise off), the side padding on
 * the pill, and an outlined one's 2px ring in the label's ink. Placed in a
 * row of `Text`, or nested in a `Text`, where React Native sets a view inline.
 */
export function chipInlineStyle(theme: UiTheme, variant: ChipVariant, color: ChipColor): { container: ViewStyle; label: TextStyle } {
  const container: ViewStyle = {
    height: 'auto',
    marginLeft: CHIP_INLINE.gap,
    transform: [{ translateY: -CHIP_INLINE.raise }],
    borderRadius: CHIP_INLINE.radius,
    paddingLeft: CHIP_INLINE.paddingX,
    paddingRight: CHIP_INLINE.paddingX,
    ...(variant === 'outlined'
      ? { borderWidth: CHIP_INLINE.borderWidth, borderColor: isAccented(color) ? theme.palette[color].main : theme.palette.text.primary }
      : {}),
  };
  return { container, label: { paddingLeft: 0, paddingRight: 0 } };
}
