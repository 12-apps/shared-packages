import type { ImageStyle, TextStyle, ViewStyle } from 'react-native';

import type { ChipColor, ChipVariant, ChipWeight } from './Chip.base';
import { inkOnWash } from './Chip.ink';
import { tapReach } from '../../../platform/tap-reach';
import {
  CHIP_INLINE,
  CHIP_LABEL_WEIGHTS,
  CHIP_DISABLED_OPACITY,
  CHIP_FONT_SIZE,
  CHIP_RADIUS,
  CHIP_SIZES,
  CHIP_WRAP_PADDING_Y,
  DELETE_ICON_ALPHA,
  DELETE_ICON_ON_COLOR_ALPHA,
  OUTLINED_BORDER_ALPHA,
  OUTLINED_HOVER_ALPHA,
  SOFT_GROUND_ALPHA,
  SOFT_HOVER_ALPHA,
  SOFT_WARNING_LIGHT_DARKEN,
  type ChipMuiSize,
  type ChipSizeMetrics,
} from './Chip.metrics';
import { alpha, darken } from '../../../tokens/color';
import { BLACK, WHITE } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';

/** MUI's `action.selectedOpacity`; its hover wash adds `OUTLINED_HOVER_ALPHA` on top. */
const SELECTED_OPACITY = 0.08;

export interface ChipPaint {
  container: ViewStyle;
  /** The web's `:hover` background, which touch has no equivalent of. */
  pressed: ViewStyle;
  label: TextStyle;
  deleteColor: string;
  /** The ink of a pressed `soft` chip, where its stronger ground needs another. */
  pressedInk?: Pick<ChipPaint, 'label' | 'deleteColor'>;
}

/** `neutral` is MUI's `default`: no accent, the ink and the ramp instead. */
const isAccented = (color: ChipColor): boolean => color !== 'neutral';

/** An unaccented chip's hairline, which follows the mode rather than a hue. */
const neutralBorder = (theme: UiTheme): string =>
  theme.mode === 'light' ? theme.palette.grey[400] : theme.palette.grey[700];

function filledPaint(theme: UiTheme, color: ChipColor): ChipPaint {
  if (!isAccented(color)) {
    return {
      container: { backgroundColor: theme.palette.action.selected },
      pressed: { backgroundColor: alpha(theme.palette.action.selected, SELECTED_OPACITY + OUTLINED_HOVER_ALPHA) },
      label: { color: theme.palette.text.primary },
      deleteColor: alpha(theme.palette.text.primary, DELETE_ICON_ALPHA),
    };
  }
  const accent = theme.palette[color];
  return {
    container: { backgroundColor: accent.main },
    pressed: { backgroundColor: accent.hover ?? accent.dark },
    label: { color: accent.contrastText },
    deleteColor: alpha(accent.contrastText, DELETE_ICON_ON_COLOR_ALPHA),
  };
}

/** The chip's ink on one of its soft washes, over the page and the paper. */
const softInk = (theme: UiTheme, ink: string, wash: string): string =>
  inkOnWash(theme, ink, wash, () => [theme.palette.background.default, theme.palette.background.paper], { white: WHITE, black: BLACK });

function softPaint(theme: UiTheme, color: ChipColor): ChipPaint {
  if (!isAccented(color)) {
    const { selected, hover } = theme.palette.action;
    const { secondary } = theme.palette.text;
    const deleteColor = alpha(secondary, DELETE_ICON_ALPHA);
    return {
      container: { backgroundColor: selected },
      pressed: { backgroundColor: hover },
      label: { color: softInk(theme, secondary, selected), fontWeight: '600' },
      deleteColor,
      pressedInk: { label: { color: softInk(theme, secondary, hover), fontWeight: '600' }, deleteColor },
    };
  }
  const accent = theme.palette[color];
  // The ink that reads on a 14% tint: `dark` over a light page, `light` over a dark
  // one; a light-mode warning darkens `dark` further, as the web does (FUT-4464).
  const lightInk = color === 'warning' ? darken(accent.dark, SOFT_WARNING_LIGHT_DARKEN) : accent.dark;
  const step = theme.mode === 'dark' ? accent.light : lightInk;
  const [rest, held] = [alpha(accent.main, SOFT_GROUND_ALPHA), alpha(accent.main, SOFT_HOVER_ALPHA)];
  // Then held at 4.5:1 on the ground each state paints, as the web's is.
  const [ink, pressedInk] = [softInk(theme, step, rest), softInk(theme, step, held)];
  return {
    container: { backgroundColor: rest },
    pressed: { backgroundColor: held },
    label: { color: ink, fontWeight: '600' },
    deleteColor: ink,
    pressedInk: { label: { color: pressedInk, fontWeight: '600' }, deleteColor: pressedInk },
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
  return {
    container: { ...border, borderColor: dashed ? accent.main : alpha(accent.main, OUTLINED_BORDER_ALPHA) },
    pressed: { backgroundColor: alpha(accent.main, OUTLINED_HOVER_ALPHA) },
    label: { color: accent.main },
    deleteColor: alpha(accent.main, OUTLINED_BORDER_ALPHA),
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

/** `tapFloor` on native: the press area reaches the shared tap floor ({@link tapReach}) round a shorter pill; the pill is drawn as is. */
export function chipTapSlop(metrics: ChipSizeMetrics, tapFloor: boolean | undefined, clickable: boolean): number | undefined {
  // Opt-in: an unset `tapFloor` leaves the press area at the pill.
  return tapFloor === true && clickable ? tapReach(metrics.height) : undefined;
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
 * `wrapLabel` on native: the pill grows with its label, from its own height up,
 * and gives way to a row that has no room for it, as the web's does. An
 * `inline` pill is as tall as its label already.
 */
export function chipWrapStyle(metrics: ChipSizeMetrics, inline: boolean): { container: ViewStyle; label: TextStyle } {
  return {
    container: { height: 'auto', flexShrink: 1, ...(inline ? {} : { minHeight: metrics.height }) },
    // `minWidth`: react-native-web never shrinks words under their longest one by itself.
    label: { minWidth: 0, paddingTop: CHIP_WRAP_PADDING_Y, paddingBottom: CHIP_WRAP_PADDING_Y },
  };
}

/**
 * `inline` on native: the pill as tall as its label, the gap before it, the
 * raise as a shift up (Yoga has no baseline to raise off), the side padding on
 * the pill, and an outlined one's 2px ring in the label's ink. Placed in a
 * row of `Text`, or nested in a `Text`, where React Native sets a view inline.
 * One that `wraps` keeps the chip's own corners, clear of its first and last lines.
 */
export function chipInlineStyle(theme: UiTheme, variant: ChipVariant, color: ChipColor, wraps: boolean): { container: ViewStyle; label: TextStyle } {
  const container: ViewStyle = {
    height: 'auto',
    marginLeft: CHIP_INLINE.gap,
    transform: [{ translateY: -CHIP_INLINE.raise }],
    borderRadius: wraps ? CHIP_RADIUS : CHIP_INLINE.radius,
    paddingLeft: CHIP_INLINE.paddingX,
    paddingRight: CHIP_INLINE.paddingX,
    ...(variant === 'outlined'
      ? { borderWidth: CHIP_INLINE.borderWidth, borderColor: isAccented(color) ? theme.palette[color].main : theme.palette.text.primary }
      : {}),
  };
  return { container, label: { paddingLeft: 0, paddingRight: 0 } };
}
