import type { ImageStyle, TextStyle, ViewStyle } from 'react-native';

import type { ChipColor, ChipVariant, ChipWeight } from './Chip.base';
import { inkOnWash } from './Chip.ink';
import { type ChipColours, outlinedColours } from './Chip.paint';
import { tapReach } from '../../../platform/tap-reach';
import {
  CHIP_INLINE,
  CHIP_LABEL_WEIGHTS,
  CHIP_DISABLED_OPACITY,
  CHIP_FONT_SIZE,
  CHIP_RADIUS,
  CHIP_SIZES,
  DELETE_ICON_ALPHA,
  DELETE_ICON_ON_COLOR_ALPHA,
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
  /** A text icon's colour, where it is not the label's. */
  iconColor?: string;
  deleteColor: string;
  /** The inks of a pressed chip, where its ground needs others. */
  pressedInk?: Pick<ChipPaint, 'label' | 'iconColor' | 'deleteColor'>;
}

/** `neutral` is MUI's `default`: no accent, the ink and the ramp instead. */
const isAccented = (color: ChipColor): boolean => color !== 'neutral';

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

/** `Chip.paint.ts`'s outlined colours as styles. A press on a picked chip leaves its ground, as the web's hover does. */
function outlinedPaint(theme: UiTheme, color: ChipColor, selected: boolean, dashed: boolean): ChipPaint {
  const rest = outlinedColours(theme, color, selected ? 'selected' : 'rest');
  const pressed = selected ? rest : outlinedColours(theme, color, 'pressed');
  const inks = ({ words, mark }: ChipColours) => ({ label: { color: words }, iconColor: mark, deleteColor: mark });
  return {
    container: { backgroundColor: rest.ground ?? 'transparent', borderWidth: 1, borderStyle: dashed ? 'dashed' : 'solid', borderColor: rest.mark },
    pressed: { backgroundColor: pressed.ground, borderColor: pressed.mark },
    ...inks(rest),
    pressedInk: inks(pressed),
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
  if (variant === 'outlined') return outlinedPaint(theme, color, selected, dashed);
  return variant === 'soft' ? softPaint(theme, color) : filledPaint(theme, color);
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
 * `inline` on native: the pill as tall as its label, the gap before it, the
 * raise as a shift up (Yoga has no baseline to raise off), the side padding on
 * the pill, and an outlined one's 2px ring in the label's ink. Placed in a
 * row of `Text`, or nested in a `Text`, where React Native sets a view inline.
 */
export function chipInlineStyle(theme: UiTheme, { variant, color, selected, dashed }: { variant: ChipVariant; color: ChipColor; selected?: boolean; dashed?: boolean }): { container: ViewStyle; label: TextStyle } {
  const container: ViewStyle = {
    height: 'auto',
    marginLeft: CHIP_INLINE.gap,
    transform: [{ translateY: -CHIP_INLINE.raise }],
    borderRadius: CHIP_INLINE.radius,
    paddingLeft: CHIP_INLINE.paddingX,
    paddingRight: CHIP_INLINE.paddingX,
    ...(variant === 'outlined'
      ? { borderWidth: CHIP_INLINE.borderWidth, ...(dashed ? {} : { borderColor: outlinedColours(theme, color, selected ? 'selected' : 'rest').words }) }
      : {}),
  };
  return { container, label: { paddingLeft: 0, paddingRight: 0 } };
}
