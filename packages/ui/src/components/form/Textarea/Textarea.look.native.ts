import { Platform, type TextStyle } from 'react-native';

import {
  TEXTAREA_FOCUS_RING,
  TEXTAREA_LABEL,
  TEXTAREA_LINE_HEIGHT,
  TEXTAREA_PLACEHOLDER_OPACITY,
  TEXTAREA_SIZES,
} from './Textarea.metrics';
import { fadedInk, HELPER_TEXT, INPUT_BORDER, INPUT_FONT_SIZE, INPUT_LINE_HEIGHT } from '../Input/Input.metrics';
import { resolveFieldEdge } from '../../../tokens/field-edge.core';
import { controlNeutral } from '../../../tokens/field-paint.native';
import { edgeOnPaint, roleWordOnPaint } from '../../../tokens/painted-ground';
import { type PaintedRole, roleHalo, roleLine, roleMark } from '../../../tokens/role-paint';
import type { UiTheme } from '../../../tokens/theme';
import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';
import type { TextWeight } from '../../typography/Text/Text.base';
import { TEXT_WEIGHTS } from '../../typography/Text/Text.metrics';
import { wordHere } from '../../../tokens/words-on-fill';

/** WHAT A NATIVE `Textarea` PAINTS, AND HOW TALL IT IS, AS ARITHMETIC. */
export interface TextareaState {
  focused: boolean;
  error: boolean;
  disabled: boolean;
}

/** The screen the lines are counted on: the reader's font scale and the device's pixels. */
export interface TextareaScreen {
  fontScale: number;
  pixelRatio: number;
}

export interface TextareaRows {
  minRows: number;
  /** Absent when the box grows without a cap. */
  maxRows: number | undefined;
}

/** The web's `getColorFromTheme`: `neutral` is the controls' own grey, not a badge's. */
function accentOf(theme: UiTheme, color: ColorValue): PaintedRole {
  return color === 'neutral' ? controlNeutral(theme) : theme.palette[color];
}

/**
 * One line of the box's text, in dp.
 *
 * A device multiplies a `lineHeight` by the reader's font scale and draws it on
 * whole pixels, so the box has to count the same line: rounded up, because a
 * box a fraction short would scroll its last line.
 */
export function rowHeight(size: SizeValue, { fontScale, pixelRatio }: TextareaScreen): number {
  return Math.ceil(TEXTAREA_LINE_HEIGHT[size] * fontScale * pixelRatio) / pixelRatio;
}

/**
 * The floor and the cap of the box, borders and padding included.
 *
 * Between the two a multiline `TextInput` lays itself out at its own text, so no
 * height is ever set from a measurement. `maxRows` wins over a larger `minRows`,
 * as it does in the web's `TextareaAutosize`; Yoga alone would let the floor win.
 */
export function boxHeights(
  size: SizeValue,
  { minRows, maxRows }: TextareaRows,
  screen: TextareaScreen,
): { minHeight: number; maxHeight: number | undefined } {
  const row = rowHeight(size, screen);
  const frame = 2 * (TEXTAREA_SIZES[size].vertical + INPUT_BORDER.rest);
  const heightOf = (rows: number): number => Math.max(1, rows) * row + frame;
  const maxHeight = maxRows === undefined ? undefined : heightOf(maxRows);
  return { minHeight: Math.min(heightOf(minRows), maxHeight ?? Infinity), maxHeight };
}

/** Disabled outranks error and error outranks focus, as in every native field. */
function edgeOf(theme: UiTheme, color: ColorValue, state: TextareaState): string {
  if (state.disabled) return theme.palette.action.disabled;
  const { danger, background } = theme.palette;
  const accent = accentOf(theme, color);
  if (state.error) return edgeOnPaint(theme, roleLine(theme, danger), [background.paper], danger.main);
  if (state.focused) return edgeOnPaint(theme, roleMark(theme, accent), [background.paper], accent.main);
  return resolveFieldEdge(theme.palette.divider, theme.palette.background.paper);
}

/**
 * The box: one `TextInput` that carries its own border, padding and fill, as the
 * web's `<textarea>` does, so its padding scrolls with the text and a press
 * anywhere in it places the caret.
 *
 * The padding gives the focused border's second pixel back, so nothing moves.
 */
export function boxStyle(
  theme: UiTheme,
  color: ColorValue,
  size: SizeValue,
  state: TextareaState,
): TextStyle {
  const { vertical, horizontal, fontSize } = TEXTAREA_SIZES[size];
  const borderWidth = state.focused ? INPUT_BORDER.focused : INPUT_BORDER.rest;
  const thickened = borderWidth - INPUT_BORDER.rest;
  const edge = edgeOf(theme, color, state);

  return {
    width: '100%',
    backgroundColor: theme.palette.background.paper,
    borderColor: edge,
    borderRadius: theme.radius.field,
    borderStyle: 'solid',
    borderWidth,
    ...(state.focused
      ? { boxShadow: `0 0 0 ${TEXTAREA_FOCUS_RING.width}px ${roleHalo(state.error ? theme.palette.danger : accentOf(theme, color), TEXTAREA_FOCUS_RING.alpha)}` }
      : {}),
    // The border marks the focus. A browser's own ring is `outline-style: auto`,
    // which ignores a width of 0: naming a style is what turns it off.
    outlineStyle: 'solid',
    outlineWidth: 0,
    paddingVertical: vertical - thickened,
    paddingHorizontal: horizontal - thickened,
    color: state.disabled ? theme.palette.text.disabled : theme.palette.text.primary,
    fontFamily: theme.typography.fontFamily,
    fontSize,
    lineHeight: TEXTAREA_LINE_HEIGHT[size],
    // Android centres a tall field's text and pads its first and last lines.
    textAlignVertical: 'top',
    includeFontPadding: false,
    ...GROWS_IN_A_BROWSER,
  };
}

/**
 * A `<textarea>` does not grow with its text as a multiline `TextInput` does on
 * a device. This one declaration makes it, with nothing measured; React Native
 * has no such style, so a device never receives it.
 */
const GROWS_IN_A_BROWSER: TextStyle =
  Platform.OS === 'web' ? ({ fieldSizing: 'content' } as TextStyle) : {};

/** The quiet ink at full strength; a disabled box keeps its fade. */
export function textareaPlaceholderInk(theme: UiTheme, disabled: boolean): string {
  return disabled ? fadedInk(theme.palette.text.secondary, TEXTAREA_PLACEHOLDER_OPACITY) : theme.palette.text.secondary;
}

/** The web's static label: body type at a medium weight, in the text's own ink. */
export function textareaLabelStyle(theme: UiTheme, error: boolean, weight?: TextWeight): TextStyle {
  return {
    color: error ? roleWordOnPaint(theme, theme.palette.danger) : wordHere(theme, 'primary'),
    fontFamily: theme.typography.fontFamily,
    fontSize: INPUT_FONT_SIZE,
    fontWeight: weight ? (String(TEXT_WEIGHTS[weight]) as TextStyle['fontWeight']) : TEXTAREA_LABEL.fontWeight,
    lineHeight: INPUT_LINE_HEIGHT,
    marginBottom: theme.spacing(TEXTAREA_LABEL.gap),
  };
}

/** The web's `FormHelperText` outside a `FormControl`: caption type, no inset. */
export function textareaHelperStyle(theme: UiTheme, error: boolean): TextStyle {
  return {
    color: error ? roleWordOnPaint(theme, theme.palette.danger) : wordHere(theme, 'secondary'),
    fontFamily: theme.typography.fontFamily,
    fontSize: HELPER_TEXT.fontSize,
    lineHeight: HELPER_TEXT.fontSize * HELPER_TEXT.lineHeight,
    marginTop: theme.spacing(TEXTAREA_LABEL.gap),
  };
}
