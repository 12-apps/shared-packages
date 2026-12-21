import * as React from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type PressableStateCallbackType,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { resolveButtonProps } from './Button.helpers';
import {
  BUTTON_FONT_WEIGHT,
  BUTTON_ICON_GAP_UNITS,
  BUTTON_LINE_HEIGHT,
  BUTTON_SIZES,
  BUTTON_WASH_ALPHA,
  GLASS_BACKGROUND_ALPHA,
  GLASS_BACKGROUND_ALPHA_PRESSED,
  GLASS_BORDER_ALPHA,
  GLOW_INNER_ALPHA,
  GLOW_RADIUS,
  PULSE_ALPHA,
  PULSE_DURATION_MS,
  PULSE_SPREAD,
  buttonPalette,
  gradientStops,
  quietInk,
} from './Button.metrics';
import type { ButtonProps, ButtonVariant } from './Button.types.native';
import { edgeOnSurfaces, fillUnderInk, holdContrast, LABEL_MIN_CONTRAST, solidAtRest } from './Button.hover';
import { hiddenWhile, Label, loadingName, Spinner } from './Button.native.loading';
import { childTestId, resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { resolveFieldEdge } from '../../../tokens/field-edge.core';
import { FIELD_BORDER_WIDTH, fieldHeightPx } from '../../../tokens/field-height.core';
import { alpha, blend } from '../../../tokens/color';
import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';
import { inkOver, type UiPaletteColor, type UiTheme } from '../../../tokens/theme';

/** MUI's `min-width` for a button that carries a label. */
const MIN_WIDTH = 64;

interface Paint {
  container: ViewStyle;
  pressed: ViewStyle;
  label: TextStyle;
}

/**
 * What the web's `VARIANT_STYLES` paint, as three React Native styles: at rest,
 * while pressed (the web's `:hover`, which touch has no equivalent of), and the
 * label. Same palette arithmetic, same alphas.
 *
 * `gradient` is the one honest gap: React Native core has no gradient fill, so
 * it paints the gradient's first stop. A host wanting the real thing adds a
 * gradient library; the parity ledger records this.
 */
/** What a pressed fill is stepped toward when the label would lose AA: the two absolutes. */
const ABSOLUTES = { white: '#fff', black: '#000' };

/** A coloured label held at AA on the page and the paper (outline and glass, as on the web). */
const groundInk = (palette: UiPaletteColor, theme: UiTheme): string =>
  holdContrast(palette.main, [theme.palette.background.default, theme.palette.background.paper], LABEL_MIN_CONTRAST, ABSOLUTES);

/** As the web's `gradientInk` + `heldStops` (FUT-7096): ink by inkOver over both stops, each stop held under it. */
function gradientPaint([from, to]: readonly [string, string], palette: UiPaletteColor): Paint {
  const ink = inkOver([from, to], palette.contrastText || ABSOLUTES.white);
  return {
    container: { backgroundColor: fillUnderInk(from, ink, ABSOLUTES) },
    pressed: { backgroundColor: fillUnderInk(to, ink, ABSOLUTES) },
    label: { color: ink },
  };
}

/** A solid fill: its rest pair held at AA too, not only the pressed one (FUT-4894). */
function solidPaint(palette: UiPaletteColor): Paint {
  const { ink, fill } = solidAtRest(palette.main, palette.contrastText || '#fff', ABSOLUTES);
  return {
    container: { backgroundColor: fill },
    pressed: { backgroundColor: fillUnderInk(palette.dark, ink, ABSOLUTES) },
    label: { color: ink },
  };
}

/** A coloured outline: its colour for the border, its label held at AA, washed when pressed. */
function outlineOf(palette: UiPaletteColor, wash: string, theme: UiTheme): Paint {
  const paper = theme.palette.background.paper;
  return {
    container: { backgroundColor: 'transparent', borderWidth: FIELD_BORDER_WIDTH, borderColor: palette.main },
    pressed: {
      backgroundColor: wash,
      borderColor: edgeOnSurfaces(palette.dark, [paper, blend(paper, palette.main, BUTTON_WASH_ALPHA)], ABSOLUTES),
    },
    label: { color: groundInk(palette, theme) },
  };
}

/**
 * A neutral outline, as on the web: it rests on the one field border and
 * writes in the theme's text ink, a role that turns with the mode — grey 700
 * was dark on a dark ground.
 */
function neutralOutline(theme: UiTheme): Paint {
  const ink = theme.palette.text.primary;
  return {
    container: {
      backgroundColor: 'transparent',
      borderWidth: FIELD_BORDER_WIDTH,
      borderColor: resolveFieldEdge(theme.palette.divider, theme.palette.background.paper),
    },
    pressed: { backgroundColor: alpha(ink, BUTTON_WASH_ALPHA), borderColor: theme.palette.text.secondary },
    label: { color: ink },
  };
}

export function paintFor(
  theme: UiTheme,
  variant: ButtonVariant,
  color: ColorValue,
  palette: UiPaletteColor,
  active: boolean,
): Paint {
  const wash = alpha(palette.main, BUTTON_WASH_ALPHA);
  switch (variant) {
    case 'outline':
      return color === 'neutral' ? neutralOutline(theme) : outlineOf(palette, wash, theme);
    case 'ghost':
      return {
        container: { backgroundColor: 'transparent' },
        pressed: { backgroundColor: wash },
        label: { color: quietInk(theme, palette) },
      };
    case 'text':
      return {
        container: { backgroundColor: active ? wash : 'transparent' },
        pressed: { backgroundColor: wash },
        label: { color: quietInk(theme, palette) },
      };
    case 'glass':
      return {
        container: {
          backgroundColor: alpha(theme.palette.background.paper, GLASS_BACKGROUND_ALPHA),
          borderWidth: 1,
          borderColor: alpha(theme.palette.divider, GLASS_BORDER_ALPHA),
        },
        pressed: { backgroundColor: alpha(theme.palette.background.paper, GLASS_BACKGROUND_ALPHA_PRESSED) },
        // Held at AA as an outline's label is (FUT-4894).
        label: { color: groundInk(palette, theme) },
      };
    case 'gradient':
      return gradientPaint(gradientStops(theme, color, palette), palette);
    default:
      return solidPaint(palette);
  }
}

/** MUI's disabled treatment per variant family, so a disabled button reads as one on both sides. */
function disabledPaint(theme: UiTheme, variant: ButtonVariant): Paint {
  const filled = variant === 'solid' || variant === 'gradient' || variant === 'glass';
  return {
    container: filled
      ? { backgroundColor: theme.palette.action.disabledBackground, borderWidth: 0 }
      : variant === 'outline'
        ? { backgroundColor: 'transparent', borderWidth: 1, borderColor: theme.palette.action.disabledBackground }
        : { backgroundColor: 'transparent' },
    pressed: {},
    label: { color: theme.palette.action.disabled },
  };
}

function sizeStyle(theme: UiTheme, size: SizeValue, iconOnly: boolean, hasIcon: boolean): ViewStyle {
  const metrics = BUTTON_SIZES[size];
  // The theme's field height for the size, as on the web: a button stands
  // level with the field beside it, and an icon-only one is that square.
  const height = fieldHeightPx(theme.fieldHeight, size);
  if (iconOnly) {
    return { padding: 0, minWidth: height, minHeight: height };
  }
  return {
    minHeight: height,
    paddingVertical: 0,
    paddingHorizontal: metrics.paddingHorizontal,
    minWidth: MIN_WIDTH,
    gap: hasIcon ? theme.spacing(BUTTON_ICON_GAP_UNITS) : undefined,
  };
}

function glowStyle(palette: UiPaletteColor): ViewStyle {
  return Platform.select<ViewStyle>({
    android: { elevation: 8 },
    default: {
      shadowColor: palette.main,
      shadowOpacity: GLOW_INNER_ALPHA,
      shadowRadius: GLOW_RADIUS,
      shadowOffset: { width: 0, height: 0 },
    },
  });
}

/** The web's `::after` pulse ring: a looped scale-and-fade behind the button. */
function Pulse({ color, radius, testID }: { color: string; radius: number; testID: string }): React.JSX.Element {
  const progress = React.useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: PULSE_DURATION_MS,
        easing: Easing.out(Easing.ease),
        useNativeDriver: Platform.OS !== 'web',
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [progress]);

  return (
    <Animated.View
      testID={testID}
      aria-hidden
      style={[
        StyleSheet.absoluteFill,
        {
          pointerEvents: 'none',
          borderRadius: radius,
          backgroundColor: color,
          opacity: progress.interpolate({ inputRange: [0, 0.7, 1], outputRange: [PULSE_ALPHA, 0, 0] }),
          transform: [
            { scale: progress.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1 + PULSE_SPREAD / 40, 1] }) },
          ],
        },
      ]}
    />
  );
}

type ResolvedProps = ReturnType<typeof resolveButtonProps<ButtonProps>>;

interface ButtonLook {
  inactive: boolean;
  palette: UiPaletteColor;
  radius: number;
  label: TextStyle;
  container: (state: PressableStateCallbackType) => StyleProp<ViewStyle>;
}

/**
 * Whether the button clips what it draws.
 *
 * The web button is `overflow: hidden` (its ripple needs it) unless the pulse
 * ring turns it visible; on native the glow's shadow needs it visible too,
 * because a view's own shadow is clipped by its own overflow there.
 *
 * An Android button never clips (FUT-3775). There, a clipped solid button that
 * turned enabled — after a disable or a loading — painted its new fill and no
 * label: an adopter's cancel, help and delivery sheets showed a red block
 * with no text. The same button unclipped draws its label in every state
 * (measured on an Android emulator with a pixel check). Nothing else needs the
 * clip there: the label, icon and spinner sit inside the padding. The ripple
 * did, since its mask is a square, so a native press shows the variant's
 * pressed paint alone, as on iOS, and `ripple` only matters on the web.
 */
export function overflowOf(visible: boolean, os: typeof Platform.OS = Platform.OS): ViewStyle['overflow'] {
  return visible || os === 'android' ? 'visible' : 'hidden';
}

const SIDE_MARGINS = ['margin', 'marginHorizontal', 'marginLeft', 'marginRight', 'marginStart', 'marginEnd'] as const;

/**
 * `fullWidth`: stretched across a column; across a row, `width: '100%'` gives
 * way (`flexShrink`) to siblings that do not shrink. A side margin the caller
 * sets would be added to that 100% and overflow a column, so it keeps the
 * stretch alone, which takes margins off the width.
 */
function fullWidthStyle(style: ButtonProps['style']): StyleProp<ViewStyle> {
  const own = StyleSheet.flatten(style);
  const margined = SIDE_MARGINS.some((key) => own?.[key] !== undefined);
  return margined ? styles.fullWidth : [styles.fullWidth, styles.fullRow];
}

/**
 * Everything the button paints, decided once per render from the resolved
 * props and the theme. Kept out of the component so the component reads as
 * structure — what renders where — and this reads as arithmetic.
 */
function buttonLook(theme: UiTheme, props: ResolvedProps): ButtonLook {
  const { variant, color, size, loading, icon, children, glow, pulse, active, disabled, underline, weight, minTapHeight, fullWidth, style } = props;
  const palette = buttonPalette(theme, color);
  // Loading keeps the icon (transparent), so it changes neither the shape nor the gap (FUT-3646).
  const iconOnly = icon != null && children == null;
  const inactive = Boolean(disabled) || loading;
  const paint = inactive ? disabledPaint(theme, variant) : paintFor(theme, variant, color, palette, active);
  // The theme's one field radius, so a button and the input beside it agree.
  const radius = theme.radius.field;
  const metrics = BUTTON_SIZES[size];
  const overflow = overflowOf(Boolean(pulse || glow));
  const sized = sizeStyle(theme, size, iconOnly, icon != null);
  // `minTapHeight`: a floor under the size's own height, never below it (the web's `max()`).
  const floor = minTapHeight === undefined ? null : { minHeight: Math.max(fieldHeightPx(theme.fieldHeight, size), minTapHeight) };
  const glowing = glow && !inactive ? glowStyle(palette) : null;

  return {
    inactive,
    palette,
    radius,
    label: {
      fontFamily: theme.typography.fontFamily,
      fontSize: metrics.fontSize,
      lineHeight: metrics.fontSize * BUTTON_LINE_HEIGHT,
      fontWeight: String(weight === 'bold' ? theme.typography.weights.bold : BUTTON_FONT_WEIGHT) as TextStyle['fontWeight'],
      textAlign: 'center',
      // `underline` (FUT-6094): the label's own line, in its own (or disabled) ink.
      ...(underline ? { textDecorationLine: 'underline' as const } : null),
      ...paint.label,
    },
    container: (state) => [
      styles.base,
      { borderRadius: radius, overflow },
      sized,
      floor,
      paint.container,
      state.pressed && !inactive ? paint.pressed : null,
      glowing,
      fullWidth ? fullWidthStyle(style) : null,
      style,
    ],
  };
}

export const Button = React.forwardRef<View, ButtonProps>((rawProps, ref) => {
  const resolved = resolveButtonProps(rawProps);
  // `ripple` and `keepFocus` are web-only: kept out of `others` so they never
  // reach the Pressable (see overflowOf, and NATIVE-NOTES.md for `keepFocus`).
  const {
    loading,
    loadingLabel,
    icon,
    iconPosition,
    pulse,
    ripple: _ripple,
    keepFocus: _keepFocus,
    children,
    onClick,
    onPress,
    ...others
  } = resolved;
  const theme = useUiTheme();
  const look = buttonLook(theme, resolved);

  // The shared stories pass `'data-testid'` as a plain prop; honour it here and
  // keep all three spellings off the element (react-native-web would drop them).
  const testId = resolveTestId(others, 'button');
  const idFor = (suffix: string) => childTestId(others, suffix, 'button');
  const rest = withoutTestIdProps(others);
  // `buttonLook` consumed these; they are not Pressable props.
  const { variant: _v, color: _c, size: _s, glow: _g, active: _a, disabled: _d, underline: _u, weight: _w, minTapHeight: _m, fullWidth: _f, style: _st, ...pressable } =
    rest;

  const handlePress = (event: GestureResponderEvent): void => {
    onClick?.(event);
    onPress?.(event);
  };

  const iconNode = icon ? (
    <View style={[styles.icon, hiddenWhile(loading)]} testID={idFor('icon')}>
      {icon}
    </View>
  ) : null;

  return (
    <Pressable
      ref={ref}
      role="button"
      aria-disabled={look.inactive}
      aria-busy={loading}
      aria-label={loadingName(loading, children)}
      disabled={look.inactive}
      onPress={handlePress}
      style={look.container}
      testID={testId}
      {...pressable}
    >
      {pulse && !look.inactive ? <Pulse color={look.palette.main} radius={look.radius} testID={idFor('pulse')} /> : null}
      {iconPosition === 'left' ? iconNode : null}
      <Label loading={loading} label={look.label} testID={idFor('busy-label')}>
        {children}
      </Label>
      {iconPosition === 'right' ? iconNode : null}
      {loading ? <Spinner color={look.label.color as string} testID={idFor('loading')} label={loadingLabel} /> : null}
    </Pressable>
  );
});

Button.displayName = 'Button';

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
    position: 'relative',
  },
  fullWidth: { alignSelf: 'stretch' },
  fullRow: { width: '100%', flexShrink: 1 },
  icon: { alignItems: 'center', justifyContent: 'center' },
});
