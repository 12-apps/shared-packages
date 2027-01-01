import type { ImageStyle, TextStyle, ViewStyle } from 'react-native';

import type { ChipColor, ChipVariant, ChipWeight } from './Chip.base';
import { chipColours, type ChipColours } from './Chip.paint';
import { tapReach } from '../../../platform/tap-reach';
import {
  CHIP_INLINE_BORDER_PX,
  CHIP_INLINE_GAP_PX,
  CHIP_INLINE_PADDING_PX,
  CHIP_INLINE_RADIUS_PX,
  CHIP_INLINE_RAISE_PX,
  CHIP_LABEL_WEIGHTS,
  CHIP_DISABLED_OPACITY,
  CHIP_EDGE_PX,
  CHIP_FONT_SIZE,
  CHIP_RADIUS,
  CHIP_SIZES,
  CHIP_WRAP_PADDING_Y,
  type ChipMuiSize,
  type ChipSizeMetrics,
} from './Chip.metrics';
import type { UiTheme } from '../../../tokens/theme';

export interface ChipPaint {
  container: ViewStyle;
  /** The web's `:hover` background, which touch has no equivalent of. */
  pressed: ViewStyle;
  /** A pressed outlined chip's ring, laid under the caller's own `style`. */
  pressedRing?: ViewStyle;
  label: TextStyle;
  /** A text icon's colour, where it is not the label's. */
  iconColor: string;
  deleteColor: string;
  /** The line inside a ground that what lies around swallows, laid over the pill so that it takes no width. */
  edge?: ViewStyle;
  /** The inks of a pressed chip, where its ground needs others. */
  pressedInk?: Pick<ChipPaint, 'label' | 'iconColor' | 'deleteColor' | 'edge'>;
}

/**
 * `Chip.paint.ts`'s colours, which the web reads too, as React Native styles. `selected` tints an OUTLINED chip; a
 * filled one is already solid. `dashed` dashes an outlined chip's border and is ignored on the other variants. An
 * `inline` one's ring is in the label's ink in every state, unless it is dashed. `radius` is the pill's own: the
 * line inside it follows the same corners.
 */
export function chipPaint(theme: UiTheme, variant: ChipVariant, color: ChipColor, selected: boolean, dashed = false, inline = false, radius: ViewStyle['borderRadius'] = CHIP_RADIUS): ChipPaint {
  const outlined = variant === 'outlined';
  const ringOf = ({ edge, words, mark }: ChipColours): string => edge ?? (inline && !dashed ? words : mark);
  const [rest, pressed] = (['rest', 'pressed'] as const).map((state) => chipColours(theme, { variant, color, selected }, state)) as [ChipColours, ChipColours];
  const inks = ({ words, mark, edge }: ChipColours) => ({
    // A soft chip's state is read at a glance: the label is set semibold.
    label: { color: words, ...(variant === 'soft' && { fontWeight: '600' as const }) },
    iconColor: mark,
    deleteColor: mark,
    edge: outlined || !edge ? undefined : ({ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderWidth: CHIP_EDGE_PX, borderColor: edge, borderRadius: radius } as const),
  });
  return {
    container: { backgroundColor: rest.ground ?? 'transparent', ...(outlined && { borderWidth: 1, borderStyle: dashed ? 'dashed' : 'solid', borderColor: ringOf(rest) }) },
    pressed: { backgroundColor: pressed.ground },
    ...(outlined && { pressedRing: { borderColor: ringOf(pressed) } }),
    ...inks(rest),
    pressedInk: inks(pressed),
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
 * the pill, and an outlined one's 2px ring ({@link chipPaint} colours it). Placed in a
 * row of `Text`, or nested in a `Text`, where React Native sets a view inline.
 * One that `wraps` keeps the chip's own corners, clear of its first and last lines.
 */
export function chipInlineStyle(variant: ChipVariant, wraps: boolean): { container: ViewStyle; label: TextStyle } {
  const container: ViewStyle = {
    height: 'auto',
    marginLeft: CHIP_INLINE_GAP_PX,
    transform: [{ translateY: -CHIP_INLINE_RAISE_PX }],
    borderRadius: wraps ? CHIP_RADIUS : CHIP_INLINE_RADIUS_PX,
    paddingLeft: CHIP_INLINE_PADDING_PX,
    paddingRight: CHIP_INLINE_PADDING_PX,
    ...(variant === 'outlined' ? { borderWidth: CHIP_INLINE_BORDER_PX } : {}),
  };
  return { container, label: { paddingLeft: 0, paddingRight: 0 } };
}
