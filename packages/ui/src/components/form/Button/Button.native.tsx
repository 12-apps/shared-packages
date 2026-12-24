import * as React from 'react';
import {
  Platform,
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
  BUTTON_WASH_ALPHA,
  GLASS_BACKGROUND_ALPHA,
  GLASS_BACKGROUND_ALPHA_PRESSED,
  GLASS_BORDER_ALPHA,
  GLOW_INNER_ALPHA,
  GLOW_RADIUS,
  buttonPalette,
  gradientStops,
  quietInk,
} from './Button.metrics';
import type { ButtonProps, ButtonVariant } from './Button.types.native';
import { edgeOnSurfaces } from './Button.hover';
import { ButtonContent, loadingName, Spinner } from './Button.native.loading';
import { ProgressContent, ProgressLabel } from './Button.native.progress';
import { gradientPaint, groundInk, solidPaint, painted, washedInk, washedOver, washOf, type Paint } from './Button.native.paint';
import { Pulse } from './Button.native.pulse';
import { buttonTakesNoPress, disabledPaint, useButtonActivity, waitingPaint, type ButtonActivity } from './Button.native.activity';
import { tapFloors } from './Button.native.tap';
import { useSubmitterScope } from '../../../platform/form-scope.native';
import { useWaits } from './Button.native.waits';
import type { NoPressRuled } from '../../../platform/takes-no-press';
import { childTestId, resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { OnFill } from '../../../provider/OnFill.native';
import { OnPageTheme, useHeldTheme } from '../../../provider/PageTheme.native';
import { OptionPressable } from '../../layout/ChoiceRow/option-slot.native';
import { faintInk } from '../../../tokens/faint-mark';
import { controlEdge } from '../../../tokens/field-edge.core';
import { FIELD_BORDER_WIDTH, fieldHeightPx } from '../../../tokens/field-height.core';
import { alpha } from '../../../tokens/color';
import { declaredPair, tintOf } from '../../../tokens/declared-role';
import { inkOn, pageGrounds } from '../../../tokens/hold-contrast';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';
import { onSurface } from '../../../tokens/page-around';
import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';
import { pageAround } from '../../../tokens/page-around';
import type { Ground } from '../../../tokens/surface-theme';
import { type UiPaletteColor, type UiTheme } from '../../../tokens/theme';

/** MUI's `min-width` for a button that carries a label. */
const MIN_WIDTH = 64;

/** A coloured outline: its colour for the border, its label held at `text`, washed when pressed. */
function outlineOf(palette: UiPaletteColor, theme: UiTheme): Paint {
  const { nonText } = theme.contrast;
  const wash = washOf(theme, groundInk(palette, theme), tintOf(palette));
  const under = theme.heldOn ?? [theme.palette.background.paper];
  return {
    container: { backgroundColor: 'transparent', borderWidth: FIELD_BORDER_WIDTH, borderColor: edgeOnSurfaces(palette.main, pageGrounds(theme), ABSOLUTE_INK, nonText) },
    pressed: {
      backgroundColor: painted(wash),
      borderColor: edgeOnSurfaces(palette.dark, [...under, ...washedOver(under, wash)], ABSOLUTE_INK, nonText),
    },
    label: { color: groundInk(palette, theme) },
    pressedInk: washedInk(groundInk(palette, theme), palette, theme),
  };
}

/**
 * A neutral outline, as on the web: it rests on the one field border and
 * writes in the theme's text ink, a role that turns with the mode — grey 700
 * was dark on a dark ground.
 */
function neutralOutline(theme: UiTheme): Paint {
  if (theme.heldOn) return neutralOutlineOn(theme, theme.heldOn);
  const ink = theme.palette.text.primary;
  return {
    container: {
      backgroundColor: 'transparent',
      borderWidth: FIELD_BORDER_WIDTH,
      borderColor: controlEdge(theme, theme.contrast.nonText),
    },
    pressed: { backgroundColor: alpha(ink, BUTTON_WASH_ALPHA), borderColor: theme.palette.text.secondary },
    label: { color: ink },
  };
}

/** The same outline on grounds that are not the page: its line is held on them, washed when pressed. */
function neutralOutlineOn(theme: UiTheme, grounds: readonly string[]): Paint {
  const { primary: ink, secondary } = theme.palette.text;
  const wash = washOf(theme, ink, ink);
  const line = (on: readonly string[]): string => edgeOnSurfaces(inkOn(secondary, theme.palette.background.paper), on, ABSOLUTE_INK, theme.contrast.nonText);
  return {
    container: { backgroundColor: 'transparent', borderWidth: FIELD_BORDER_WIDTH, borderColor: line(grounds) },
    pressed: { backgroundColor: painted(wash), borderColor: line([...grounds, ...washedOver(grounds, wash)]) },
    label: { color: ink },
  };
}

export function paintFor(
  page: UiTheme,
  variant: ButtonVariant,
  color: ColorValue,
  palette: UiPaletteColor,
  active: boolean,
): Paint {
  if (variant === 'solid') return solidPaint(palette, page);
  if (variant === 'gradient') return gradientPaint(gradientStops(page, color, palette), palette, page);
  const theme = onSurface(page);
  const wash = painted(washOf(theme, quietInk(theme, palette), tintOf(palette)));
  switch (variant) {
    case 'outline':
      return color === 'neutral' ? neutralOutline(theme) : outlineOf(palette, theme);
    case 'ghost':
      return {
        container: { backgroundColor: 'transparent' },
        pressed: { backgroundColor: wash },
        label: { color: quietInk(theme, palette) },
        pressedInk: washedInk(quietInk(theme, palette), palette, theme),
      };
    case 'text':
      return {
        container: { backgroundColor: active ? wash : 'transparent' },
        pressed: { backgroundColor: wash },
        label: { color: quietInk(theme, palette) },
        pressedInk: washedInk(quietInk(theme, palette), palette, theme),
      };
    default:
      return {
        container: {
          backgroundColor: painted(washOf(theme, groundInk(palette, theme), theme.palette.background.paper, GLASS_BACKGROUND_ALPHA)),
          borderWidth: 1,
          borderColor: faintInk(theme, ({ divider }) => alpha(divider, GLASS_BORDER_ALPHA)),
        },
        pressed: { backgroundColor: painted(washOf(theme, groundInk(palette, theme), theme.palette.background.paper, GLASS_BACKGROUND_ALPHA_PRESSED)) },
        // Held at AA as an outline's label is (FUT-4894).
        label: { color: groundInk(palette, theme) },
      };
  }
}

/** The grey a disabled button lays, over the surface around it; null on the page, where an icon keeps the ink it was given. */
function greyGround(theme: UiTheme, variant: ButtonVariant): Ground | null {
  const { backgroundColor } = disabledPaint(theme, variant).container as { backgroundColor: string };
  return pageAround(theme) && backgroundColor !== 'transparent' ? { fills: [backgroundColor] } : null;
}

/** The ground of the label and icon: a filled button's fill at rest, or the grey of a disabled one; null for one that lets the page through, is held or busy. */
function buttonGround(theme: UiTheme, { variant, color }: ResolvedProps, activity: ButtonActivity): Ground | null {
  if (activity === 'disabled') return greyGround(theme, variant);
  if (activity !== 'idle' || (variant !== 'solid' && variant !== 'gradient')) return null;
  const palette = buttonPalette(theme, color);
  const { backgroundColor } = paintFor(theme, variant, color, palette, false).container as { backgroundColor: string };
  return { fills: [backgroundColor], typed: [variant === 'gradient' ? gradientStops(theme, color, palette)[0] : declaredPair(palette).main] };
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
 * A button label's type, with no ink: the one source for the Button's own label
 * and for a library piece that sets a label in another ink inside a Button (the
 * native `SocialLoginButton`'s brand ink), so the two cannot drift apart.
 */
export function buttonLabelType(
  theme: UiTheme,
  size: SizeValue,
  { weight, labelAlign }: { weight?: ResolvedProps['weight']; labelAlign?: ResolvedProps['labelAlign'] } = {},
): TextStyle {
  const { fontSize } = BUTTON_SIZES[size];
  return {
    fontFamily: theme.typography.fontFamily,
    fontSize,
    lineHeight: fontSize * BUTTON_LINE_HEIGHT,
    fontWeight: String(weight === 'bold' ? theme.typography.weights.bold : BUTTON_FONT_WEIGHT) as TextStyle['fontWeight'],
    textAlign: labelAlign === 'start' ? 'left' : 'center',
  };
}

/** The label's type and ink: the variant's paint over it, and the waiting paint over both. */
function labelStyle(theme: UiTheme, props: ResolvedProps, paint: TextStyle, waiting: TextStyle | undefined): TextStyle {
  const { size, weight, labelAlign, underline } = props;
  return {
    ...buttonLabelType(theme, size, { weight, labelAlign }),
    // `underline` (FUT-6094): the label's own line, in its own (or disabled) ink.
    ...(underline ? { textDecorationLine: 'underline' as const } : null),
    ...paint,
    ...waiting,
  };
}

/**
 * Everything the button paints, decided once per render from the resolved
 * props and the theme. Kept out of the component so the component reads as
 * structure — what renders where — and this reads as arithmetic.
 */
function buttonLook(theme: UiTheme, props: ResolvedProps, activity: ButtonActivity): ButtonLook {
  const { variant, color, size, icon, children, glow, pulse, active, minTapHeight, inline, fullWidth, labelAlign, style } = props;
  const palette = buttonPalette(theme, color);
  // Loading keeps the icon (transparent), so it changes neither the shape nor the gap (FUT-3646).
  const iconOnly = icon != null && children == null;
  const inactive = activity !== 'idle';
  const greyed = activity === 'disabled' || activity === 'loading';
  const paint: Paint = greyed ? disabledPaint(theme, variant) : paintFor(theme, variant, color, palette, active);
  const waiting = waitingPaint(theme, activity, palette);
  // The theme's one field radius, so a button and the input beside it agree.
  const radius = theme.radius.field;
  const overflow = overflowOf(Boolean(pulse || glow));
  const sized = sizeStyle(theme, size, iconOnly, icon != null);
  // `minTapHeight` and `inline`: floors under the size's own height (Button.native.tap.ts).
  const floors = tapFloors(theme, size, minTapHeight, inline);
  const glowing = glow && !inactive ? glowStyle(palette) : null;

  return {
    inactive,
    palette,
    radius,
    label: labelStyle(theme, props, paint.label, waiting?.label),
    pressedInk: inactive ? undefined : paint.pressedInk,
    container: (state) => [
      styles.base,
      { borderRadius: radius, overflow },
      sized,
      ...floors,
      paint.container,
      waiting?.container,
      state.pressed && !inactive ? paint.pressed : null,
      glowing,
      fullWidth ? styles.fullWidth : null,
      labelAlign === 'start' ? styles.start : null,
      typeof style === 'function' ? style(state) : style,
    ],
  };
}

type Press = (event: GestureResponderEvent) => void;

/** One press for the web's `onClick` and the native `onPress`. */
const pressBoth = (onClick: Press | undefined, onPress: Press | null | undefined): Press => (event) => {
  onClick?.(event);
  onPress?.(event);
};

/** How a button that waits draws itself: in a browser it is pressed and hovered like any other. */
const AT_REST = { pressed: false, hovered: false };

export const Button = React.forwardRef<View, ButtonProps>((rawProps, ref) => {
  const resolved = resolveButtonProps(rawProps);
  // `ripple` and `keepFocus` are web-only: kept out of `others` so they never
  // reach the Pressable (see overflowOf, and NATIVE-NOTES.md for `keepFocus`).
  const {
    loading: _loading,
    loadingLabel,
    progress,
    type,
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
  const theme = useHeldTheme();
  const activity = useButtonActivity(resolved);
  const loading = activity === 'loading';
  const filled = resolved.variant === 'solid' || resolved.variant === 'gradient';
  const waits = useWaits(activity, ref, resolved);
  const look = buttonLook(theme, resolved, activity);
  const form = useSubmitterScope(type === 'submit', look.inactive);
  const ground = buttonGround(theme, resolved, activity);

  // Honour the shared stories' plain `'data-testid'` prop; all three spellings stay off the element (react-native-web would drop them).
  const testId = resolveTestId(others, 'button');
  const idFor = (suffix: string) => childTestId(others, suffix, 'button');
  const rest = withoutTestIdProps(others);
  // `buttonLook` consumed these; they are not Pressable props.
  const { variant: _v, color: _c, size: _s, glow: _g, active: _a, disabled: _d, underline: _u, weight: _w, minTapHeight: _m, inline: _i, fullWidth: _f, labelAlign: _l, wrapLabel, style: _st, ...pressable } =
    rest;

  const press = pressBoth(onClick, onPress);
  const handlePress = (event: GestureResponderEvent): void => {
    press(event);
    // The browser's own order: the press first, and a handler may stop the submit.
    if (!event?.isDefaultPrevented?.()) form?.submit();
  };

  const contentIn = (label: TextStyle) =>
    progress ? (
      <ProgressContent progress={progress} palette={look.palette} radius={look.radius} label={look.label} idFor={idFor} />
    ) : (
      <OnPageTheme paper={false} fill={ground}>
        <ButtonContent
          icon={icon && filled ? <OnFill ink={look.inactive ? undefined : (look.label.color as string)}>{icon}</OnFill> : icon}
          iconPosition={iconPosition}
          loading={loading}
          label={label}
          onFill={filled && activity !== 'disabled'}
          testID={testId}
          wrap={wrapLabel}
        >
          {children}
        </ButtonContent>
      </OnPageTheme>
    );

  return (
    <OptionPressable
      copy={progress ? <ProgressLabel progress={progress} label={look.label} /> : contentIn(look.label)}
      ref={waits.ref}
      role="button"
      aria-disabled={look.inactive}
      aria-busy={loading || activity === 'progress'}
      aria-label={progress ? progress.label : loadingName(loading, children)}
      disabled={waits.disabled}
      onPress={handlePress}
      style={(state) => [waits.under, look.container(waits.under ? { ...state, ...AT_REST } : state)]}
      testID={testId}
      {...pressable}
      {...waits.over}
    >
      {({ pressed }) => (
        <>
          {pulse && !look.inactive ? <Pulse color={look.palette.main} radius={look.radius} testID={idFor('pulse')} /> : null}
          {contentIn(pressed && look.pressedInk ? { ...look.label, color: look.pressedInk } : look.label)}
          {loading ? <Spinner color={look.label.color as string} testID={idFor('loading')} label={loadingLabel} /> : null}
        </>
      )}
    </OptionPressable>
  );
});

(Button as NoPressRuled<ButtonProps>).takesNoPressWith = buttonTakesNoPress;
(Button as NoPressRuled<ButtonProps>).readsWhenOffAs = ({ progress }) => (progress ? { 'aria-busy': true } : {});
Button.displayName = 'Button';
(Button as FillsRow).fillsRow = true;
(Button as FillsRow).inlineLevel = ({ fullWidth }) => fullWidth !== true;

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
    position: 'relative',
  },
  fullWidth: { alignSelf: 'stretch' },
  start: { justifyContent: 'flex-start' },
});
