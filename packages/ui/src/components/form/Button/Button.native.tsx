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
import { edgeOnSurfaces, holdContrast, solidAtRest } from './Button.hover';
import { ButtonContent, loadingName, Spinner } from './Button.native.loading';
import { ProgressContent, ProgressLabel } from './Button.native.progress';
import { Pulse } from './Button.native.pulse';
import { buttonTakesNoPress, disabledPaint, useButtonActivity, waitingPaint, type ButtonActivity } from './Button.native.activity';
import { tapFloors } from './Button.native.tap';
import type { NoPressRuled } from '../../../platform/takes-no-press';
import { childTestId, resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { OnFill } from '../../../provider/OnFill.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { OptionPressable } from '../../layout/ChoiceRow/option-slot.native';
import { resolveFieldEdge } from '../../../tokens/field-edge.core';
import { FIELD_BORDER_WIDTH, fieldHeightPx } from '../../../tokens/field-height.core';
import { alpha, blend } from '../../../tokens/color';
import { heldPair, inkOn, pageGrounds } from '../../../tokens/hold-contrast';
import { solidHover, tintOf } from '../../../tokens/hover-fill';
import { opaqueRole } from '../../../tokens/palette-role';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';
import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';
import { type UiPaletteColor, type UiTheme } from '../../../tokens/theme';

/** MUI's `min-width` for a button that carries a label. */
const MIN_WIDTH = 64;

interface Paint {
  container: ViewStyle;
  pressed: ViewStyle;
  label: TextStyle;
  /** The label's ink while the wash is under it, where the resting one would lose the ratio (the web's `:hover` ink). */
  pressedInk?: string;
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
/** A coloured label held at AA on the page and the paper (outline and glass, as on the web). */
const groundInk = (palette: UiPaletteColor, theme: UiTheme): string =>
  holdContrast(palette.main, pageGrounds(theme), theme.contrast.text, ABSOLUTE_INK);

/** `ink` over the pressed wash of `palette`, held on the page and the paper alike (the web's `washedLabel`). */
const washedInk = (ink: string, palette: UiPaletteColor, theme: UiTheme): string =>
  holdContrast(ink, pageGrounds(theme).map((ground) => blend(ground, tintOf(palette), BUTTON_WASH_ALPHA)), theme.contrast.text, ABSOLUTE_INK);

/** As the web's `gradientInk` + `heldStops` (FUT-7096): one ink over both stops, each stop held under it. */
function gradientPaint(stops: readonly [string, string], palette: UiPaletteColor, theme: UiTheme): Paint {
  const shown = stops.map((stop) => inkOn(stop, theme.palette.background.paper));
  const { ink, fills } = heldPair(shown, palette.contrastText || ABSOLUTE_INK.white, ABSOLUTE_INK, undefined, theme.contrast.text, pageGrounds(theme), stops);
  return {
    container: { backgroundColor: fills[0] },
    pressed: { backgroundColor: fills[1] },
    label: { color: ink },
  };
}

/** A solid fill: its rest pair held at AA too, not only the pressed one (FUT-4894). */
function solidPaint(palette: UiPaletteColor, theme: UiTheme): Paint {
  const [min, grounds] = [theme.contrast.text, pageGrounds(theme)];
  const { ink, fill } = solidAtRest(palette.main, palette.contrastText || '#fff', ABSOLUTE_INK, undefined, min, grounds);
  return {
    container: { backgroundColor: fill },
    pressed: { backgroundColor: solidHover(palette, { ink, fill }, min, grounds) },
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
      borderColor: edgeOnSurfaces(palette.dark, [paper, blend(paper, tintOf(palette), BUTTON_WASH_ALPHA)], ABSOLUTE_INK, theme.contrast.nonText),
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
  const wash = alpha(tintOf(palette), BUTTON_WASH_ALPHA);
  switch (variant) {
    case 'outline':
      return color === 'neutral' ? neutralOutline(theme) : outlineOf(palette, wash, theme);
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
      return gradientPaint(gradientStops(theme, color, palette), palette, theme);
    default:
      return solidPaint(opaqueRole(theme, palette), theme);
  }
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
    pressedInk: paint.pressedInk,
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

export const Button = React.forwardRef<View, ButtonProps>((rawProps, ref) => {
  const resolved = resolveButtonProps(rawProps);
  // `ripple` and `keepFocus` are web-only: kept out of `others` so they never
  // reach the Pressable (see overflowOf, and NATIVE-NOTES.md for `keepFocus`).
  const {
    loading: _loading,
    loadingLabel,
    progress,
    type: _type,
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
  const activity = useButtonActivity(resolved);
  const loading = activity === 'loading';
  const filled = resolved.variant === 'solid' || resolved.variant === 'gradient';
  const look = buttonLook(theme, resolved, activity);

  // Honour the shared stories' plain `'data-testid'` prop; all three spellings stay off the element (react-native-web would drop them).
  const testId = resolveTestId(others, 'button');
  const idFor = (suffix: string) => childTestId(others, suffix, 'button');
  const rest = withoutTestIdProps(others);
  // `buttonLook` consumed these; they are not Pressable props.
  const { variant: _v, color: _c, size: _s, glow: _g, active: _a, disabled: _d, underline: _u, weight: _w, minTapHeight: _m, inline: _i, fullWidth: _f, labelAlign: _l, wrapLabel, style: _st, ...pressable } =
    rest;

  const handlePress = (event: GestureResponderEvent): void => {
    onClick?.(event);
    onPress?.(event);
  };

  const contentIn = (label: TextStyle) =>
    progress ? (
      <ProgressContent progress={progress} palette={look.palette} radius={look.radius} label={look.label} idFor={idFor} />
    ) : (
      <ButtonContent
        icon={icon && filled && !look.inactive ? <OnFill ink={look.label.color as string}>{icon}</OnFill> : icon}
        iconPosition={iconPosition}
        loading={loading}
        label={label}
        onFill={filled && activity !== 'disabled'}
        testID={testId}
        wrap={wrapLabel}
      >
        {children}
      </ButtonContent>
    );

  return (
    <OptionPressable
      copy={progress ? <ProgressLabel progress={progress} label={look.label} /> : contentIn(look.label)}
      ref={ref}
      role="button"
      aria-disabled={look.inactive}
      aria-busy={loading || activity === 'progress'}
      aria-label={progress ? progress.label : loadingName(loading, children)}
      disabled={look.inactive}
      onPress={handlePress}
      style={look.container}
      testID={testId}
      {...pressable}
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
