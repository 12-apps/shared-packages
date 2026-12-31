import type { TextStyle, ViewStyle } from 'react-native';

import type { InputBaseProps, InputVariant } from './Input.base';
import {
  disabledGround,
  filledTint,
  HELPER_TEXT,
  INPUT_MUI_SIZE,
  INPUT_BORDER,
  INPUT_FONT_SIZE,
  INPUT_GRADIENT,
  INPUT_LABEL,
  INPUT_LINE_HEIGHT,
  INPUT_PULSE,
  UNDERLINE_COLOR,
  glassTint,
  gradientStops,
  inputPadding,
  placeholderInk,
} from './Input.metrics';
import { NATIVE_TEXT_ALIGN, TEXT_WEIGHTS } from '../../typography/Text/Text.metrics';
import { disabledFieldInk, disabledFieldTints } from '../../../tokens/disabled-field';
import { resolveFieldEdge, resolveFieldEdgeOnAll } from '../../../tokens/field-edge.core';
import { fieldLabelInk } from '../../../tokens/field-label';
import { paintedOver } from '../../../tokens/hold-contrast';
import { edgeOnPaint, FAINTEST, inkOnPaint, type Paints, roleWordOnPaint, wordOnPaint } from '../../../tokens/painted-ground';
import { remember } from '../../../tokens/remember';
import { roleHalo, roleLine, roleMark, roleTyped, roleWash } from '../../../tokens/role-paint';
import type { UiTheme } from '../../../tokens/theme';
import type { SizeValue } from '../../../tokens/vocabulary';
import { wordHere } from '../../../tokens/words-on-fill';

/**
 * WHAT A NATIVE `Input` PAINTS, AS ARITHMETIC.
 *
 * Kept out of `Input.native.tsx` so that file reads as structure — label, box,
 * value, helper — and this one reads as the decisions: which border, how thick,
 * what colour, and where the value sits inside it.
 */
export interface FieldState {
  focused: boolean;
  error: boolean;
  /** The warning tone; the caller has already let `error` win. */
  warning?: boolean;
  disabled: boolean;
  /** What the field's own effects paint under its label ({@link behindLabel}). */
  behind?: Paints;
}

/** Which edges a variant draws. `filled` and `underline` rule only the bottom. */
const BORDER_SIDES: Record<InputVariant, 'all' | 'bottom'> = {
  outlined: 'all',
  glass: 'all',
  gradient: 'all',
  filled: 'bottom',
  underline: 'bottom',
};

/**
 * Whether the web draws this border on an absolutely positioned element.
 *
 * MUI's `notchedOutline` fieldset and the `::before` / `::after` underlines
 * cost no height — the field is the field height tall WITH its border. `glass` and
 * `gradient` instead put a real `border` on the input root, which does add to
 * the box, so the web field is 2px and 4px taller respectively. React Native
 * has only the second kind, so the first three compensate below.
 */
const BORDER_IS_FREE: Record<InputVariant, boolean> = {
  outlined: true,
  filled: true,
  underline: true,
  glass: false,
  gradient: false,
};

/**
 * How thick. The outline family thickens on focus (MUI's `borderWidth: 2` on
 * `.Mui-focused .notchedOutline`), and so does `glass` (FUT-8116): its 1px
 * edge only changed colour, so a focused glass field in error or warning looked
 * exactly like a resting one. `gradient` goes from its 2px ring to 3px for the
 * same reason: in a tone, its darker focus shade was 1.13:1 to 1.35:1 against
 * the resting one, no mark at all once the browser outline is gone.
 */
export function borderWidthFor(variant: InputVariant, focused: boolean): number {
  if (variant === 'gradient') return focused ? INPUT_GRADIENT.focusedBorderWidth : INPUT_GRADIENT.borderWidth;
  return focused ? INPUT_BORDER.focused : INPUT_BORDER.rest;
}

/**
 * How much of the border the inset gives back. Where the web's border costs no
 * height, all of it; where it adds to the box (`glass`, `gradient`), only what
 * focus adds over the resting width, so a focused glass field keeps its size.
 */
function borderInset(variant: InputVariant, focused: boolean): number {
  const width = borderWidthFor(variant, focused);
  return BORDER_IS_FREE[variant] ? width : width - borderWidthFor(variant, false);
}

/**
 * The width the border takes out of the horizontal inset. Exported because the
 * `Select` draws the same box and has to place its arrow inside the same edge.
 */
export function horizontalBorderInset(variant: InputVariant, focused: boolean): number {
  if (BORDER_SIDES[variant] !== 'all') return 0;
  return borderInset(variant, focused);
}

/** The variants whose own edge is the box, and so mark focus with a darker shade. */
const SHADES_ON_FOCUS: ReadonlySet<InputVariant> = new Set<InputVariant>(['glass', 'gradient']);

/** The edges of a focused field, walked once for a theme. */
const focusedEdges = remember<string>(100);

/**
 * What colour. Error and disabled outrank focus, as they do in MUI's source
 * order; a resting `filled` keeps MUI's own underline grey because the web
 * override only replaces its background.
 *
 * `glass` and `gradient` draw the tone's `.dark` shade while focused, error and
 * warning included: in a tone their edge kept the `.main` shade, so focus
 * showed nothing at all (FUT-8116). In a tone that shade is walked until it
 * clears 3:1 on both sides of the edge ({@link focusedShadedEdge}).
 */
function pageEdge(theme: UiTheme, variant: InputVariant, state: FieldState): string {
  const shadesOnFocus = state.focused && SHADES_ON_FOCUS.has(variant);
  const tone = toneOf(theme, state);
  if (tone) return shadesOnFocus ? focusedShadedEdge(theme, variant, tone.dark) : roleLine(theme, tone);
  const { primary } = theme.palette;
  if (variant === 'gradient' && state.focused) return focusedShadedEdge(theme, variant, primary.dark);
  if (variant === 'gradient' || state.focused) return roleMark(theme, primary);
  return restingEdge(theme, variant);
}

/** The shade the edge had before it was held on anything: no fill around a field may leave it reading lower than this. */
function typedEdge(theme: UiTheme, variant: InputVariant, state: FieldState): string {
  const role = toneOf(theme, state) ?? (state.focused || variant === 'gradient' ? theme.palette.primary : undefined);
  if (!role) return restingEdge(theme, variant);
  return state.focused && SHADES_ON_FOCUS.has(variant) && (variant === 'gradient' || role !== theme.palette.primary) ? role.dark : role.main;
}

/** `ink` of a word on the tint of a disabled field. */
export const disabledWord = (theme: UiTheme, variant: InputVariant, ink: string): string => disabledFieldInk(theme, ink, disabledGround(theme, variant));

/** `ink` of a mark on the tint of a disabled field, or of its edge, which `straddles`. */
export const disabledMark = (theme: UiTheme, variant: InputVariant, ink: string, straddles?: boolean): string =>
  disabledFieldInk(theme, ink, disabledGround(theme, variant), { as: 'nonText', straddles });

/** {@link pageEdge}, held inside a filled `Box` on the fill outside the field and on what the field paints inside. */
function borderColorFor(theme: UiTheme, variant: InputVariant, state: FieldState): string {
  if (state.disabled) return disabledMark(theme, variant, theme.palette.action.disabled, true);
  const inside = backgroundFor(theme, variant, state);
  return edgeOnPaint(theme, pageEdge(theme, variant, state), inside ? [inside] : [], typedEdge(theme, variant, state));
}

/** The edge of a field nobody is in and nothing is wrong with. */
const restingEdge = (theme: UiTheme, variant: InputVariant): string =>
  variant === 'filled' ? UNDERLINE_COLOR[theme.mode] : resolveFieldEdge(theme.palette.divider, theme.palette.background.paper);

/** The tone a field in error or warning draws its edge in; error wins. */
function toneOf(theme: UiTheme, state: FieldState): UiTheme['palette']['danger'] | undefined {
  if (state.error) return theme.palette.danger;
  if (state.warning) return theme.palette.warning;
  return undefined;
}

/**
 * A focused toned `glass` edge, or a focused `gradient` one: the role's `.dark` shade, walked
 * to the nearest tone that clears 3:1 against BOTH sides of the edge, the
 * focused fill inside (flattened on the paper) and the paper outside. Light
 * warning's `.dark` was 2.93:1 on the gradient's focused wash and dark danger's
 * 2.81:1 (FUT-8116); the other pairs already clear and are returned unchanged.
 */
function focusedShadedEdge(theme: UiTheme, variant: InputVariant, shade: string): string {
  const paper = theme.palette.background.paper;
  // `glass` washes the paper with itself, so its inside IS the paper.
  const inside = variant === 'gradient' ? paintedOver([roleWash(theme.palette.primary, INPUT_GRADIENT.fill.focused)], [paper]) : [];
  const [own = paper, ...others] = [...inside, paper];
  return focusedEdges(`${own}|${shade}`, () => resolveFieldEdgeOnAll(shade, [own, ...others]), theme);
}

/** The fill behind the value. `outlined` and `underline` have none. */
function backgroundFor(theme: UiTheme, variant: InputVariant, state: FieldState): string | undefined {
  const tinted = state.focused ? 'focused' : 'rest';
  switch (variant) {
    case 'filled':
      return state.disabled ? disabledFieldTints(theme, disabledGround(theme, variant))[0] : filledTint(theme, tinted);
    case 'glass':
      return state.disabled ? disabledFieldTints(theme, disabledGround(theme, variant))[0] : glassTint(theme, tinted);
    case 'gradient':
      // The first stop of the web's 135° fill; React Native core has no gradient.
      return state.disabled ? disabledFieldTints(theme, disabledGround(theme, variant))[0] : gradientStops(theme, tinted)[0];
    default:
      return undefined;
  }
}

/** Every tint a variant paints under its words, at rest and focused: they keep one ink through both. */
export const fieldPaints = (theme: UiTheme, variant: InputVariant): Paints =>
  [[false, true].flatMap((focused) => backgroundFor(theme, variant, { focused, error: false, disabled: false }) ?? [])];

/**
 * The theme's one field radius: `filled` rounds its top two corners with it,
 * `underline` none, the rest all four.
 */
function radiusFor(theme: UiTheme, variant: InputVariant): ViewStyle {
  if (variant === 'underline') return {};
  if (variant === 'filled') {
    return { borderTopLeftRadius: theme.radius.field, borderTopRightRadius: theme.radius.field };
  }
  return { borderRadius: theme.radius.field };
}

/** The border as React Native writes it: a width per side, one colour, one style. */
function borderStyle(variant: InputVariant, width: number, color: string, state: FieldState): ViewStyle {
  // MUI draws a disabled `filled` or `standard` underline dotted.
  const style: ViewStyle['borderStyle'] =
    state.disabled && BORDER_SIDES[variant] === 'bottom' ? 'dotted' : 'solid';
  const sides: ViewStyle =
    BORDER_SIDES[variant] === 'bottom' ? { borderBottomWidth: width } : { borderWidth: width };
  return { ...sides, borderColor: color, borderStyle: style };
}

/** The value's side, weight and digits, from the props `Input` shares with `Text`; what is left out is not declared. */
export function valueTypeStyle({
  align,
  weight,
  tabularNums,
}: Pick<InputBaseProps, 'align' | 'weight' | 'tabularNums'>): TextStyle {
  return {
    ...(align ? { textAlign: NATIVE_TEXT_ALIGN[align] } : {}),
    ...(weight ? { fontWeight: String(TEXT_WEIGHTS[weight]) as TextStyle['fontWeight'] } : {}),
    ...(tabularNums ? { fontVariant: ['tabular-nums'] } : {}),
  };
}

/**
 * No browser focus ring on the value. A browser's own ring is `outline-style:
 * auto`, which ignores a width of 0: naming a style is what turns it off, as
 * `SearchPalette`'s field does. Shared with `InputOTP`'s cells.
 */
export const NO_BROWSER_OUTLINE = { outlineStyle: 'solid', outlineWidth: 0 } as const satisfies TextStyle;

export interface FieldLook {
  /** The row the border is drawn on: fill, edges, corners and horizontal inset. */
  box: ViewStyle;
  /** The `TextInput` itself: type, ink and the vertical inset. */
  value: TextStyle;
  placeholder: string;
}

/**
 * The field, in absolute numbers.
 *
 * The horizontal inset sits on the ROW rather than on the `TextInput`, which is
 * what MUI does the moment an adornment appears (`paddingLeft: 14` moves to the
 * input root and the input's own goes to 0) — so one rule serves a field with
 * adornments and one without.
 *
 * Where the web's border costs no height, the inset gives the border back its
 * width, so the box is the theme's field height (40px by default) and the
 * value does not shift by a pixel when the focused border thickens. Where it
 * does cost height, the inset gives back only what focus adds.
 *
 * The value carries a solid, zero-width outline: on react-native-web a focused
 * `TextInput` otherwise draws the browser's own `auto` ring inside the box,
 * which a width of 0 alone does not remove (FUT-8116). The box already marks
 * focus.
 */
export function fieldLook(
  theme: UiTheme,
  variant: InputVariant,
  size: SizeValue,
  state: FieldState,
): FieldLook {
  const padding = inputPadding(variant, size, theme.fieldHeight);
  const width = borderWidthFor(variant, state.focused);
  const inset = borderInset(variant, state.focused);
  const sides = BORDER_SIDES[variant];
  const horizontal = sides === 'all' ? inset : 0;
  const ground = backgroundFor(theme, variant, state);
  const paints = fieldPaints(theme, variant);

  return {
    box: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingLeft: padding.left - horizontal,
      paddingRight: padding.right - horizontal,
      backgroundColor: ground,
      ...radiusFor(theme, variant),
      ...borderStyle(variant, width, borderColorFor(theme, variant, state), state),
    },
    value: {
      flex: 1,
      minWidth: 0,
      fontFamily: theme.typography.fontFamily,
      fontSize: INPUT_FONT_SIZE,
      lineHeight: INPUT_LINE_HEIGHT,
      color: state.disabled ? disabledWord(theme, variant, theme.palette.text.disabled) : wordOnPaint(theme, theme.palette.text.primary, paints),
      paddingTop: padding.top - (sides === 'all' ? inset : 0),
      paddingBottom: padding.bottom - inset,
      paddingHorizontal: 0,
      ...NO_BROWSER_OUTLINE,
    },
    placeholder: state.disabled ? disabledWord(theme, variant, placeholderInk(theme, true)) : placeholderInk(theme, false, paints),
  };
}

/** The quiet ink of what stands beside the value. On a disabled field it reads what the ink of the theme did. */
export const adornmentInk = (theme: UiTheme, variant: InputVariant, disabled: boolean): string =>
  disabled ? disabledWord(theme, variant, theme.palette.text.secondary) : wordOnPaint(theme, theme.palette.text.secondary, fieldPaints(theme, variant));

export const adornmentStyle = (theme: UiTheme, variant: InputVariant, disabled: boolean): TextStyle => ({
  color: adornmentInk(theme, variant, disabled),
  fontFamily: theme.typography.fontFamily,
});

/**
 * What the effects of a field lay under the label above it, beside the bare ground: the halo of a `glow`, at half its
 * strength where it is cast and down to nothing above, and the bar of a `pulse`.
 */
export const behindLabel = (theme: UiTheme, glow: number, pulse: boolean): Paints => [
  ...(glow > 0 ? [[glow / 2, FAINTEST].map((strength) => roleHalo(theme.palette.primary, strength))] : []),
  ...(pulse ? [roleTyped(theme.palette.primary, INPUT_PULSE.opacity)] : []),
];

/**
 * The label's ink. MUI's `FormLabel` is `text.secondary`, the focus colour is
 * the primary as a word, and error and disabled are declared after it and win.
 * It reads on what the field's effects paint under it as on what lies around.
 */
const labelInk = (theme: UiTheme, state: FieldState): string => {
  if (state.disabled) return theme.palette.text.disabled;
  const { behind = [] } = state;
  const reading = (ink: string, typed = ink): string => (behind.length > 0 ? inkOnPaint(theme, { ink, typed, paints: behind, straddles: true }) : ink);
  if (state.error) return reading(roleWordOnPaint(theme, theme.palette.danger));
  if (state.warning) return reading(roleWordOnPaint(theme, theme.palette.warning));
  return state.focused ? reading(fieldLabelInk(theme), theme.palette.primary.main) : reading(wordHere(theme, 'secondary'));
};

export function labelStyle(theme: UiTheme, variant: InputVariant, size: SizeValue, state: FieldState): TextStyle {
  return {
    color: labelInk(theme, state),
    fontFamily: theme.typography.fontFamily,
    fontSize: INPUT_FONT_SIZE * INPUT_LABEL.scale,
    marginBottom: INPUT_LABEL.gap,
    // Aligned with the value it names: the web's floating label and the input
    // share one left inset (14px outlined, 12px filled, 0 standard).
    marginLeft: inputPadding(variant, size, theme.fieldHeight).left,
  };
}

/**
 * `FormHelperText`: caption type, 3px below the field, inset 14px when
 * contained — and 4px below at MUI's `small` density, which `INPUT_MUI_SIZE`
 * selects for `xs`, `sm` and `md` (`FormHelperText.js`: `marginTop: 3`, then a
 * `size: 'small'` variant raising it to 4).
 */
export function helperStyle(
  theme: UiTheme,
  variant: InputVariant,
  size: SizeValue,
  state: FieldState,
): TextStyle {
  return {
    color: state.disabled
      ? theme.palette.text.disabled
      : state.error
        ? roleWordOnPaint(theme, theme.palette.danger)
        : state.warning
          ? roleWordOnPaint(theme, theme.palette.warning)
          : wordHere(theme, 'secondary'),
    fontFamily: theme.typography.fontFamily,
    fontSize: HELPER_TEXT.fontSize,
    lineHeight: HELPER_TEXT.fontSize * HELPER_TEXT.lineHeight,
    marginTop: INPUT_MUI_SIZE[size] === 'small' ? HELPER_TEXT.marginTopSmall : HELPER_TEXT.marginTop,
    marginHorizontal: variant === 'underline' ? 0 : HELPER_TEXT.marginHorizontal,
  };
}
