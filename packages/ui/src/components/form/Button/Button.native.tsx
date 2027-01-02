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
  BUTTON_PILL_RADIUS,
} from './Button.metrics';
import type { ButtonProps, ButtonVariant } from './Button.types.native';
import { useButtonBelow } from './Button.native.below';
import { ButtonContent, loadingName, Spinner } from './Button.native.loading';
import { disabledPaint } from './Button.native.off';
import { ProgressContent, ProgressLabel } from './Button.native.progress';
import { glowStyle, Pulse } from './Button.native.pulse';
import { buttonHeldByForm, buttonTakesNoPress, buttonVisibleText, useButtonActivity, waitingPaint, type ButtonActivity } from './Button.native.activity';
import { heldHere, paintsMark, pressedLook } from './Button.native.press';
import { shapeStyles, sizeStyle, tapFloors } from './Button.native.tap';
import { useWaits } from './Button.native.waits';
import { useSubmitterScope } from '../../../platform/form-scope.native';
import type { NoPressRuled } from '../../../platform/takes-no-press';
import { OnPage } from '../../../platform/on-page.native';
import { childTestId, resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { OptionPressable } from '../../layout/ChoiceRow/option-slot.native';
import { ABSOLUTE_INK } from '../../../tokens/absolute-ink.core';
import { resolveContrast } from '../../../tokens/contrast.core';
import { controlEdge, controlWord, layerOf, movedFillLine } from '../../../tokens/control-ink';
import { resolveFieldEdge } from '../../../tokens/field-edge.core';
import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height.core';
import { controlPaint, inkOnStops, isBrand, type SolidPaint } from '../../../tokens/brand-fill';
import { fillUnderInk, gradientLabel, solidAtRest, stopsUnderInk } from '../../../tokens/held-pair';
import { type PaintedRole, roleLine, roleWord } from '../../../tokens/role-paint';
import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';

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
/** The default number for a word: a brand's stops move for it and for no stricter one. */
const DEFAULT_WORD = resolveContrast().text;
/** The number the theme declares for a word. */
const wordNumber = (theme: UiTheme): number => resolveContrast(theme.contrast).text;

/** As the web's `gradientInk` + `gradientGround` (FUT-7096): one ink over both stops, each held under it, a brand's at the default number only. */
function gradientPaint(theme: UiTheme, color: ColorValue, palette: UiPaletteColor): Paint {
  const stops = gradientStops(theme, color, palette);
  const min = wordNumber(theme);
  const own = gradientLabel(stops, palette.contrastText || ABSOLUTE_INK.white);
  const held = stopsUnderInk(stops, own, ABSOLUTE_INK, isBrand(color) ? DEFAULT_WORD : min);
  const [from, to] = held;
  return { container: { backgroundColor: from }, pressed: { backgroundColor: to }, label: { color: isBrand(color) ? inkOnStops(held, own, min) : own } };
}

const signalPaint = (theme: UiTheme, { main, contrastText, dark }: UiPaletteColor): SolidPaint => {
  const min = wordNumber(theme);
  const { ink, fill } = solidAtRest(main, contrastText || ABSOLUTE_INK.white, ABSOLUTE_INK, undefined, min);
  return { fill, ink, hover: fillUnderInk(dark, ink, ABSOLUTE_INK, min) };
};

const solidOf = (theme: UiTheme, color: ColorValue, palette: UiPaletteColor): SolidPaint =>
  controlPaint(theme, color, palette, () => signalPaint(theme, palette));

/**
 * A solid: a brand's colour as typed, or a signal's fill, whose rest pair is held too (FUT-4894), in a line where a stricter
 * number moved the fill of that state out of sight. One that draws its line only while pressed keeps the room of it at rest.
 */
function solidPaint(theme: UiTheme, color: ColorValue, palette: UiPaletteColor): Paint {
  const { fill, ink, hover } = solidOf(theme, color, palette);
  const stood = solidOf(theme.contrast ? { ...theme, contrast: undefined } : theme, color, palette);
  const [line, pressedLine] = [movedFillLine(theme, stood.fill, fill), movedFillLine(theme, stood.hover, hover)];
  return {
    container: { backgroundColor: fill, ...(line || pressedLine ? { borderWidth: FIELD_BORDER_WIDTH, borderColor: line ?? fill } : null) },
    pressed: { backgroundColor: hover, ...(pressedLine ? { borderColor: pressedLine } : null) },
    label: { color: ink },
  };
}

/** The ink of an outline or a glass label: a card's one ink (`labelInk`), else the button's colour, held on the bare ground. {@link heldHere} holds it on the button's own wash. */
const colorInk = (theme: UiTheme, palette: UiPaletteColor & PaintedRole): string => theme.palette.labelInk ?? controlWord(theme, [palette.main, roleWord(palette)]);

/** A coloured outline, washed when pressed. Its edge is the colour itself, held at rest and on the wash at the theme's number for a boundary. */
function outlineOf(palette: UiPaletteColor & PaintedRole, wash: string, theme: UiTheme): Paint {
  return {
    container: { backgroundColor: 'transparent', borderWidth: FIELD_BORDER_WIDTH, borderColor: controlEdge(theme, [palette.main, roleLine(theme, palette)]) },
    pressed: { backgroundColor: wash, borderColor: controlEdge(theme, [palette.dark], wash) },
    label: { color: colorInk(theme, palette) },
  };
}

/**
 * A neutral outline, as on the web: it rests on the one field border and
 * writes in the theme's text ink, a role that turns with the mode — grey 700
 * was dark on a dark ground.
 */
function neutralOutline(theme: UiTheme): Paint {
  const ink = theme.palette.text.primary;
  const wash = layerOf(ink, BUTTON_WASH_ALPHA);
  return {
    container: {
      backgroundColor: 'transparent',
      borderWidth: FIELD_BORDER_WIDTH,
      borderColor: controlEdge(theme, [resolveFieldEdge(theme.palette.divider, theme.palette.background.paper)]),
    },
    pressed: { backgroundColor: wash, borderColor: controlEdge(theme, [theme.palette.text.secondary], wash) },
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
  const wash = layerOf(theme.palette.labelInk ?? palette.main, BUTTON_WASH_ALPHA);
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
    case 'glass': {
      const [rest, lit] = [GLASS_BACKGROUND_ALPHA, GLASS_BACKGROUND_ALPHA_PRESSED].map((share) => layerOf(theme.palette.background.paper, share)) as [string, string];
      const line = layerOf(theme.palette.divider, GLASS_BORDER_ALPHA);
      return {
        container: { backgroundColor: rest, borderWidth: FIELD_BORDER_WIDTH, borderColor: controlEdge(theme, [line], rest) },
        pressed: { backgroundColor: lit, borderColor: controlEdge(theme, [line], paintsMark() ? rest : lit) },
        label: { color: colorInk(theme, palette) },
      };
    }
    case 'gradient':
      return gradientPaint(theme, color, palette);
    default:
      return solidPaint(theme, color, palette);
  }
}

type ResolvedProps = ReturnType<typeof resolveButtonProps<ButtonProps>>;

/** The corner and, when asked, the border line: `shape`, `borderStyle` and, on a live button, `borderColor`. */
const edgesOf = (theme: UiTheme, { shape, borderStyle, borderColor }: ResolvedProps, greyed: boolean) => ({
  radius: shape === 'pill' ? BUTTON_PILL_RADIUS : theme.radius.field,
  line: borderStyle ? { borderStyle } : null,
  rest: borderColor && !greyed ? { borderColor: theme.palette[borderColor] } : null,
});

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
  const { variant, color, size, icon, children, glow, pulse, active, minTapHeight, minTapWidth, inline, labelAlign, tapSize, paddingX, paddingY, dense, equalPart, style, ground } = props;
  const palette = buttonPalette(theme, color);
  // Loading keeps the icon (transparent), so it changes neither the shape nor the gap (FUT-3646).
  const iconOnly = icon != null && children == null;
  const inactive = activity !== 'idle';
  const greyed = activity === 'disabled' || activity === 'loading';
  // `ground` (FUT-7256): the live paint held on the soft ground it is told, and the greyed label calculated on it.
  const own = heldHere(theme, variant, palette, paintFor(theme, variant, color, palette, active));
  const live = ground?.(theme, variant, color === 'neutral', palette, own) ?? { paint: own, notice: undefined, on: undefined };
  const paint = greyed ? disabledPaint(theme, variant, live.on) : live.paint;
  const waiting = waitingPaint(theme, activity, palette, color);
  // The theme's one field radius, so a button and the input beside it agree; `pill` rounds the ends whole.
  const { radius, line, rest } = edgesOf(theme, props, greyed);
  const overflow = overflowOf(Boolean(pulse || glow));
  const sized = sizeStyle(theme, size, iconOnly, icon != null);
  // `minTapHeight` and `inline`: floors under the size's own height (Button.native.tap.ts).
  const floors = tapFloors(theme, size, minTapHeight, inline, iconOnly, minTapWidth);
  // `tapSize`, `paddingX`, `paddingY` and `dense`, over the size and the floors (Button.native.tap.ts).
  const shaping = shapeStyles(size, { tapSize, paddingX, paddingY, dense, equalPart, inline, iconOnly });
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
      ...shaping,
      paint.container,
      waiting?.container,
      rest,
      state.pressed && !inactive ? pressedLook(paint, own, variant, pressesOnALine({ ...props, sides: paddingX })) : null,
      line,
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
  const { variant: _v, color: _c, size: _s, glow: _g, active: _a, disabled: _d, underline: _u, weight: _w, minTapHeight: _m, minTapWidth: _mw, inline: _i, fullWidth: _f, labelAlign: _l, tapSize: _t, labelSize: _ls, paddingX: _px, paddingY: _py, dense: _de, equalPart: _eq, flex: _fl, below: _b, ground: _gr, shape: _sh, borderStyle: _bs, borderColor: _bc, noWrap, wrapLabel, style: _st, ...pressable } =
    rest;

  const handlePress = (event: GestureResponderEvent): void => {
    onClick?.(event);
    onPress?.(event);
    // The browser's own order: the press first, and a handler may stop the submit.
    // The field, not `isDefaultPrevented()`: react-native-web's key press hands over the browser's own event.
    if (!event?.defaultPrevented) form?.submit(event);
  };

  const content = progress ? (
    <ProgressContent progress={progress} color={resolved.color} palette={look.palette} radius={look.radius} label={look.label} idFor={idFor} />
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
      {pulse && !look.inactive ? <Pulse fill={look.palette.main} radius={look.radius} testID={idFor('pulse')} /> : null}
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
