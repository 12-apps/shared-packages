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
import { buttonPaper, resolveButtonProps } from './Button.helpers';
import {
  BUTTON_FONT_WEIGHT,
  BUTTON_LINE_HEIGHT,
  BUTTON_SIZES,
  BUTTON_WASH_ALPHA,
  GLASS_BACKGROUND_ALPHA,
  GLASS_BACKGROUND_ALPHA_PRESSED,
  GLASS_BORDER_ALPHA,
  buttonPalette,
  gradientStops,
  pressesOnALine,
  quietInk,
} from './Button.metrics';
import type { ButtonProps, ButtonVariant } from './Button.types.native';
import { BOUNDARY_MIN_CONTRAST, EDGE_FLOOR, edgeOnSurfaces, fillUnderInk, holdContrast, LABEL_MIN_CONTRAST, solidAtRest } from './Button.hover';
import { useButtonBelow } from './Button.native.below';
import { ButtonContent, loadingName, Spinner } from './Button.native.loading';
import { ProgressContent, ProgressLabel } from './Button.native.progress';
import { glowStyle, Pulse } from './Button.native.pulse';
import { buttonHeldByForm, buttonTakesNoPress, buttonVisibleText, useButtonActivity, waitingPaint, type ButtonActivity } from './Button.native.activity';
import { pressedLook } from './Button.native.press';
import { shapeStyles, sizeStyle, tapFloors } from './Button.native.tap';
import { useWaits } from './Button.native.waits';
import { useSubmitterScope } from '../../../platform/form-scope.native';
import type { NoPressRuled } from '../../../platform/takes-no-press';
import { OnPage } from '../../../platform/on-page.native';
import { childTestId, resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { OptionPressable } from '../../layout/ChoiceRow/option-slot.native';
import { resolveFieldEdge } from '../../../tokens/field-edge.core';
import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height.core';
import { controlPaint, type SolidPaint } from '../../../tokens/brand-fill';
import { alpha, blend } from '../../../tokens/color';
import { disabledInk } from '../../../tokens/disabled-ink';
import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';
import { inkOver, type UiPaletteColor, type UiTheme } from '../../../tokens/theme';
import { labelHere } from '../../../tokens/words-on-fill';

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
  theme.palette.labelInk ?? holdContrast(palette.main, [theme.palette.background.default, theme.palette.background.paper], LABEL_MIN_CONTRAST, ABSOLUTES);

/** As the web's `gradientInk` + `heldStops` (FUT-7096): ink by inkOver over both stops, each stop held under it. */
function gradientPaint([from, to]: readonly [string, string], palette: UiPaletteColor): Paint {
  const ink = inkOver([from, to], palette.contrastText || ABSOLUTES.white);
  return {
    container: { backgroundColor: fillUnderInk(from, ink, ABSOLUTES) },
    pressed: { backgroundColor: fillUnderInk(to, ink, ABSOLUTES) },
    label: { color: ink },
  };
}

const signalPaint = ({ main, dark, contrastText }: UiPaletteColor): SolidPaint => {
  const { ink, fill } = solidAtRest(main, contrastText || '#fff', ABSOLUTES);
  return { fill, ink, hover: fillUnderInk(dark, ink, ABSOLUTES) };
};

/** A solid: a brand's colour as typed, or a signal's fill, whose rest pair is held at AA too (FUT-4894). */
function solidPaint(theme: UiTheme, color: ColorValue, palette: UiPaletteColor): Paint {
  const { fill, ink, hover } = controlPaint(theme, color, palette, () => signalPaint(palette));
  return { container: { backgroundColor: fill }, pressed: { backgroundColor: hover }, label: { color: ink } };
}

/** A coloured outline, its label held at AA, washed when pressed. Its edge is the colour itself, held at 3:1 where the surface has a `labelInk`. */
function outlineOf(palette: UiPaletteColor, wash: string, theme: UiTheme): Paint {
  const paper = theme.palette.background.paper;
  // On a card with one ink (`labelInk`) the wash is of that ink, and no edge fades into it.
  const [lit, floor] = theme.palette.labelInk === undefined ? [palette.main, BOUNDARY_MIN_CONTRAST] : [theme.palette.labelInk, EDGE_FLOOR];
  const edge = theme.palette.labelInk === undefined ? palette.main : edgeOnSurfaces(palette.main, [paper], ABSOLUTES);
  return {
    container: { backgroundColor: 'transparent', borderWidth: FIELD_BORDER_WIDTH, borderColor: edge },
    pressed: { backgroundColor: wash, borderColor: holdContrast(palette.dark, [paper, blend(paper, lit, BUTTON_WASH_ALPHA)], floor, ABSOLUTES) },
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
  const wash = alpha(theme.palette.labelInk ?? palette.main, BUTTON_WASH_ALPHA);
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
      return solidPaint(theme, color, palette);
  }
}

/** `paint` on a filled `Box` or a gradient Card: the label of a variant with no fill of its own reads there, at rest and pressed, as on the web. */
function heldHere(theme: UiTheme, variant: ButtonVariant, paint: Paint): Paint {
  if (variant === 'solid' || variant === 'gradient') return paint;
  const [ink, rest, lit] = [paint.label.color, paint.container.backgroundColor, paint.pressed.backgroundColor] as [string, string, string];
  return { ...paint, label: { color: labelHere(theme, ink, [rest === 'transparent' ? alpha(lit, 0) : rest, lit]) } };
}

/**
 * MUI's disabled treatment per variant family, so a disabled button reads as one on both sides. Its label is in the
 * range the theme declares, on the fill or the bare page under it; on a soft ground, `on` is that ground.
 */
function disabledPaint(theme: UiTheme, variant: ButtonVariant, on?: string): Paint {
  const filled = variant === 'solid' || variant === 'gradient' || variant === 'glass';
  return {
    container: filled
      ? { backgroundColor: theme.palette.action.disabledBackground, borderWidth: 0 }
      : variant === 'outline'
        ? { backgroundColor: 'transparent', borderWidth: 1, borderColor: theme.palette.action.disabledBackground }
        : { backgroundColor: 'transparent' },
    pressed: {},
    label: { color: disabledInk(theme, { filled, on: on === undefined ? undefined : [on] }) },
  };
}

type ResolvedProps = ReturnType<typeof resolveButtonProps<ButtonProps>>;

interface ButtonLook {
  inactive: boolean;
  paper: ReturnType<typeof buttonPaper>;
  palette: UiPaletteColor;
  radius: number;
  label: TextStyle;
  /** What `ground` renders beside the label: nothing drawn, its development warning. */
  notice: React.ReactElement | undefined;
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
  { weight, labelAlign, fontSize = BUTTON_SIZES[size].fontSize }: { weight?: ResolvedProps['weight']; labelAlign?: ResolvedProps['labelAlign']; fontSize?: number } = {},
): TextStyle {
  return {
    fontFamily: theme.typography.fontFamily,
    fontSize,
    lineHeight: fontSize * BUTTON_LINE_HEIGHT,
    fontWeight: String(weight === 'bold' ? theme.typography.weights.bold : BUTTON_FONT_WEIGHT) as TextStyle['fontWeight'],
    textAlign: labelAlign === 'start' ? 'left' : 'center',
  };
}

/** The label's type and ink: the variant's paint over it, and the waiting paint over both. */
function labelStyle(theme: UiTheme, props: ResolvedProps, paint: TextStyle, waiting: TextStyle | undefined, fontSize: number | undefined): TextStyle {
  const { size, weight, labelAlign, underline } = props;
  return {
    ...buttonLabelType(theme, size, { weight, labelAlign, fontSize }),
    // `underline` (FUT-6094): the label's own line, in its own (or disabled) ink.
    ...(underline ? { textDecorationLine: 'underline' as const } : null),
    ...paint,
    ...waiting,
  };
}

/** The room the button takes: `fullWidth` across its column, `flex` its share of a row. */
const roomStyle = ({ fullWidth, flex }: ResolvedProps): ViewStyle | null => {
  if (flex === undefined) return fullWidth ? styles.fullWidth : null;
  return { ...(fullWidth ? styles.fullWidth : null), flex };
};

/**
 * Everything the button paints, decided once per render from the resolved
 * props and the theme. Kept out of the component so the component reads as
 * structure — what renders where — and this reads as arithmetic.
 */
function buttonLook(theme: UiTheme, props: ResolvedProps, activity: ButtonActivity, labelFontSize?: number): ButtonLook {
  const { variant, color, size, icon, children, glow, pulse, active, minTapHeight, inline, labelAlign, tapSize, paddingX, paddingY, dense, style, ground } = props;
  const palette = buttonPalette(theme, color);
  // Loading keeps the icon (transparent), so it changes neither the shape nor the gap (FUT-3646).
  const iconOnly = icon != null && children == null;
  const inactive = activity !== 'idle';
  const greyed = activity === 'disabled' || activity === 'loading';
  // `ground` (FUT-7256): the live paint held on the soft ground it is told, and the greyed label calculated on it.
  const own = heldHere(theme, variant, paintFor(theme, variant, color, palette, active));
  const live = ground?.(theme, variant, color === 'neutral', palette, own) ?? { paint: own, notice: undefined, on: undefined };
  const paint = greyed ? disabledPaint(theme, variant, live.on) : live.paint;
  const waiting = waitingPaint(theme, activity, palette);
  // The theme's one field radius, so a button and the input beside it agree.
  const radius = theme.radius.field;
  const overflow = overflowOf(Boolean(pulse || glow));
  const sized = sizeStyle(theme, size, iconOnly, icon != null);
  // `minTapHeight` and `inline`: floors under the size's own height (Button.native.tap.ts).
  const floors = tapFloors(theme, size, minTapHeight, inline, iconOnly);
  // `tapSize`, `paddingX`, `paddingY` and `dense`, over the size and the floors (Button.native.tap.ts).
  const shape = shapeStyles(size, { tapSize, paddingX, paddingY, dense, inline, iconOnly });
  const glowing = glow && !inactive ? glowStyle(palette) : null;

  return {
    inactive,
    paper: buttonPaper(variant, greyed, waiting !== null),
    palette,
    radius,
    label: labelStyle(theme, props, paint.label, waiting?.label, labelFontSize),
    notice: live.notice,
    container: (state) => [
      styles.base,
      { borderRadius: radius, overflow },
      sized,
      ...floors,
      ...shape,
      paint.container,
      waiting?.container,
      state.pressed && !inactive ? pressedLook(paint, own, variant, pressesOnALine({ ...props, sides: paddingX })) : null,
      glowing,
      roomStyle(props),
      labelAlign === 'start' ? styles.start : null,
      typeof style === 'function' ? style(state) : style,
    ],
  };
}

export const Button = React.forwardRef<View, ButtonProps>((rawProps, ref) => {
  // `below`: `dense` and the label's size while the container measures under its width.
  const { props: resolved, labelFontSize } = useButtonBelow(resolveButtonProps(rawProps));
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
  const theme = useUiTheme();
  const activity = useButtonActivity(resolved);
  const loading = activity === 'loading';
  const waits = useWaits(activity, ref, resolved);
  const look = buttonLook(theme, resolved, activity, labelFontSize);
  const form = useSubmitterScope(type === 'submit', look.inactive);

  // Honour the shared stories' plain `'data-testid'` prop; all three spellings stay off the element (react-native-web would drop them).
  const testId = resolveTestId(others, 'button');
  const idFor = (suffix: string) => childTestId(others, suffix, 'button');
  const rest = withoutTestIdProps(others);
  // `buttonLook` consumed these; they are not Pressable props.
  const { variant: _v, color: _c, size: _s, glow: _g, active: _a, disabled: _d, underline: _u, weight: _w, minTapHeight: _m, inline: _i, fullWidth: _f, labelAlign: _l, tapSize: _t, labelSize: _ls, paddingX: _px, paddingY: _py, dense: _de, flex: _fl, below: _b, ground: _gr, noWrap, wrapLabel, style: _st, ...pressable } =
    rest;

  const handlePress = (event: GestureResponderEvent): void => {
    onClick?.(event);
    onPress?.(event);
    // The browser's own order: the press first, and a handler may stop the submit.
    // The field, not `isDefaultPrevented()`: react-native-web's key press hands over the browser's own event.
    if (!event?.defaultPrevented) form?.submit(event);
  };

  const content = progress ? (
    <ProgressContent progress={progress} palette={look.palette} radius={look.radius} label={look.label} idFor={idFor} />
  ) : (
    <ButtonContent icon={icon} iconPosition={iconPosition} loading={loading} label={look.label} testID={testId} wrap={wrapLabel && !noWrap}>
      {children}
    </ButtonContent>
  );

  return (
    <OptionPressable
      copy={progress ? <ProgressLabel progress={progress} label={look.label} /> : content}
      role="button"
      aria-disabled={look.inactive}
      aria-busy={loading || activity === 'progress'}
      aria-label={progress ? progress.label : loadingName(loading, children)}
      onPress={waits.press(handlePress)}
      style={waits.styleOf(look.container)}
      testID={testId}
      {...pressable}
      {...waits.over}
    >
      {pulse && !look.inactive ? <Pulse color={look.palette.main} radius={look.radius} testID={idFor('pulse')} /> : null}
      <OnPage {...look.paper}>{content}</OnPage>
      {look.notice}
      {loading ? <Spinner color={look.label.color as string} testID={idFor('loading')} label={loadingLabel ?? loadingName(loading, children)} /> : null}
    </OptionPressable>
  );
});

(Button as NoPressRuled<ButtonProps>).heldByFormWith = buttonHeldByForm;
(Button as NoPressRuled<ButtonProps>).takesNoPressWith = buttonTakesNoPress;
(Button as NoPressRuled<ButtonProps>).visibleTextWith = buttonVisibleText;
(Button as NoPressRuled<ButtonProps>).readsWhenOffAs = ({ progress }) => (progress ? { 'aria-busy': true } : {});
Button.displayName = 'Button';
(Button as FillsRow).fillsRow = true;
// A `tapSize` square is never a full line: it wins over `fullWidth`. An `inline` button ignores `tapSize`.
(Button as FillsRow).inlineLevel = ({ fullWidth, tapSize, inline }) => fullWidth !== true || (tapSize !== undefined && inline !== true);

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
