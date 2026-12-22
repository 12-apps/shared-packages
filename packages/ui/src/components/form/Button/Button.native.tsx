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

import type { FillsRow } from '../../layout/Box/row-fill.native';
import { resolveButtonProps } from './Button.helpers';
import {
  BUTTON_FONT_WEIGHT,
  BUTTON_ICON_GAP_UNITS,
  BUTTON_LINE_HEIGHT,
  BUTTON_SIZES,
  GLOW_INNER_ALPHA,
  GLOW_RADIUS,
  PULSE_ALPHA,
  PULSE_DURATION_MS,
  PULSE_SPREAD,
  buttonPalette,
} from './Button.metrics';
import type { ButtonProps } from './Button.types.native';
import { hiddenWhile, Label, loadingName, Spinner } from './Button.native.loading';
import { disabledPaint, paintFor } from './Button.native.paint';
import { tapFloors } from './Button.native.tap';
import { childTestId, resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { OnFill } from '../../../provider/OnFill.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { fieldHeightPx } from '../../../tokens/field-height.core';
import type { SizeValue } from '../../../tokens/vocabulary';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';

/** MUI's `min-width` for a button that carries a label. */
const MIN_WIDTH = 64;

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
  /** The label's ink in a pressed state, when it is not the resting one. */
  pressedInk: string | undefined;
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

/**
 * Everything the button paints, decided once per render from the resolved
 * props and the theme. Kept out of the component so the component reads as
 * structure — what renders where — and this reads as arithmetic.
 */
function buttonLook(theme: UiTheme, props: ResolvedProps): ButtonLook {
  const { variant, color, size, loading, icon, children, glow, pulse, active, disabled, underline, weight, minTapHeight, inline, fullWidth, style } = props;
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
  // `minTapHeight` and `inline`: floors under the size's own height (Button.native.tap.ts).
  const floors = tapFloors(theme, size, minTapHeight, inline);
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
    pressedInk: paint.pressedInk,
    container: (state) => [
      styles.base,
      { borderRadius: radius, overflow },
      sized,
      ...floors,
      paint.container,
      state.pressed && !inactive ? paint.pressed : null,
      glowing,
      fullWidth ? styles.fullWidth : null,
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

  // Honour the shared stories' plain `'data-testid'` prop; all three spellings stay off the element (react-native-web would drop them).
  const testId = resolveTestId(others, 'button');
  const idFor = (suffix: string) => childTestId(others, suffix, 'button');
  const rest = withoutTestIdProps(others);
  // `buttonLook` consumed these; they are not Pressable props.
  const { variant: _v, color: _c, size: _s, glow: _g, active: _a, disabled: _d, underline: _u, weight: _w, minTapHeight: _m, inline: _i, fullWidth: _f, style: _st, ...pressable } =
    rest;

  const handlePress = (event: GestureResponderEvent): void => {
    onClick?.(event);
    onPress?.(event);
  };

  const filled = resolved.variant === 'solid' || resolved.variant === 'gradient';
  const iconNode = icon ? (
    <View style={[styles.icon, hiddenWhile(loading)]} testID={idFor('icon')}>
      {filled && !look.inactive ? <OnFill ink={look.label.color as string}>{icon}</OnFill> : icon}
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
      {({ pressed }) => (
        <>
          {pulse && !look.inactive ? <Pulse color={look.palette.main} radius={look.radius} testID={idFor('pulse')} /> : null}
          {iconPosition === 'left' ? iconNode : null}
          <Label loading={loading} label={pressed && look.pressedInk ? { ...look.label, color: look.pressedInk } : look.label} testID={idFor('busy-label')}>
            {children}
          </Label>
          {iconPosition === 'right' ? iconNode : null}
          {loading ? <Spinner color={look.label.color as string} testID={idFor('loading')} label={loadingLabel} /> : null}
        </>
      )}
    </Pressable>
  );
});

Button.displayName = 'Button';
(Button as FillsRow).fillsRow = true;

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
    position: 'relative',
  },
  fullWidth: { alignSelf: 'stretch' },
  icon: { alignItems: 'center', justifyContent: 'center' },
});
