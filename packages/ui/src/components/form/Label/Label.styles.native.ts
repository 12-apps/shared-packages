import type { TextStyle, ViewStyle } from 'react-native';

import type { LabelBaseProps } from './Label.base';
import {
  LABEL_ALPHA,
  LABEL_DEFAULTS,
  LABEL_GAP_UNITS,
  LABEL_GLOW_BLUR,
  LABEL_HELPER,
  LABEL_SIZES,
  LABEL_WEIGHTS,
} from './Label.metrics';
import { alpha } from '../../../tokens/color';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';

export type LabelLook = Required<
  Pick<LabelBaseProps, 'variant' | 'size' | 'color' | 'weight' | 'transform' | 'align' | 'error' | 'disabled' | 'glow'>
>;

/** The colour `error` and `disabled` override before the palette is read, as the web's `textColor`. */
export function labelInk({ palette }: UiTheme, { error, disabled, color }: LabelLook): string {
  if (error) return palette.danger.main;
  if (disabled) return palette.text.disabled;
  return color === 'neutral' ? palette.text.primary : palette[color].main;
}

/** The first stop of the web's gradient, which paints every glyph of the label, its mark included. */
function gradientInk({ palette }: UiTheme, { variant, color }: LabelLook): string | undefined {
  if (variant !== 'gradient') return undefined;
  return palette[color === 'neutral' ? 'primary' : color].light;
}

export function labelMarkInk(theme: UiTheme, look: LabelLook): string {
  return gradientInk(theme, look) ?? theme.palette.danger.main;
}

function surfaceStyle(theme: UiTheme, look: LabelLook): ViewStyle | null {
  const borderRadius = theme.spacing(LABEL_GAP_UNITS);
  switch (look.variant) {
    case 'filled':
      return { borderRadius, backgroundColor: alpha(labelInk(theme, look), LABEL_ALPHA.filled) };
    case 'outlined':
      return { borderRadius, borderWidth: 1, borderColor: alpha(labelInk(theme, look), LABEL_ALPHA.outline) };
    case 'glass':
      return {
        borderRadius,
        borderWidth: 1,
        borderColor: alpha(theme.palette.divider, LABEL_ALPHA.glassBorder),
        backgroundColor: alpha(theme.palette.background.paper, LABEL_ALPHA.glass),
      };
    case 'minimal':
      return { paddingVertical: 0, paddingHorizontal: 0 };
    default:
      return null;
  }
}

/** Widths in ems: a letter's average, a capital's extra, and the slack that keeps a short word whole. */
const LETTER_EMS = { any: 0.5, capital: 0.2, slack: 0.75 };
/** The mark, the icon or the spinner, with the space round it. */
const PIECE_EMS = 1.25;
/** Longer than a word of Portuguese or English on a form: an e-mail or a code, which breaks rather than cross the screen. */
const UNBROKEN_WORD_LETTERS = 18;

function wordEms(word: string): number {
  const letters = word.slice(0, UNBROKEN_WORD_LETTERS);
  return letters.length * LETTER_EMS.any + (letters.match(/\p{Lu}/gu)?.length ?? 0) * LETTER_EMS.capital + LETTER_EMS.slack;
}

/**
 * HOW A LABEL GIVES WAY IN A ROW: down to its longest word, as `FormLabel` and
 * `Text` do in a browser through CSS's `min-width: auto`. Yoga has no such
 * minimum, so on a device a view that may shrink ends at one letter a line, and
 * nothing there tells a word's width before the row is laid out. Counting the
 * longest word's letters is what is left. It scales with the font and is never
 * compared with the label's length.
 *
 * `null` leaves the label at its own width: it is one word, or its words cannot
 * be read (a component child). `wordsHeight` is the measured floor in a column
 * too short for the label, where Yoga has no `min-height: auto` either.
 */
export function labelShrinkStyle(
  theme: UiTheme,
  { size, transform }: LabelLook,
  words: string,
  pieces: number,
  wordsHeight: number,
): ViewStyle | null {
  const all = (transform === 'uppercase' ? words.toUpperCase() : words).split(/\s+/).filter(Boolean);
  if (all.length < 2 && words.trim().length <= UNBROKEN_WORD_LETTERS) return null;
  const { fontSize, paddingUnits } = LABEL_SIZES[size] ?? LABEL_SIZES[LABEL_DEFAULTS.size];
  const ems = Math.max(...all.map(wordEms)) + pieces * PIECE_EMS;
  return { flexShrink: 1, minWidth: Math.round(fontSize * ems + 2 * theme.spacing(paddingUnits[1])), minHeight: wordsHeight };
}

export function labelBoxStyle(theme: UiTheme, look: LabelLook): ViewStyle {
  const [vertical, horizontal] = (LABEL_SIZES[look.size] ?? LABEL_SIZES[LABEL_DEFAULTS.size]).paddingUnits;
  return {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '100%',
    gap: theme.spacing(LABEL_GAP_UNITS),
    paddingVertical: theme.spacing(vertical),
    paddingHorizontal: theme.spacing(horizontal),
    ...surfaceStyle(theme, look),
  };
}

export function labelTextStyle(theme: UiTheme, look: LabelLook): TextStyle {
  const { fontSize, lineHeight } = LABEL_SIZES[look.size] ?? LABEL_SIZES[LABEL_DEFAULTS.size];
  const ink = labelInk(theme, look);
  return {
    // Words wrap inside the label's row instead of running out of it, one long word included.
    flexShrink: 1,
    minWidth: 0,
    color: gradientInk(theme, look) ?? ink,
    fontFamily: theme.typography.fontFamily,
    fontSize,
    lineHeight: fontSize * lineHeight,
    fontWeight: `${LABEL_WEIGHTS[look.weight]}` as TextStyle['fontWeight'],
    textAlign: look.align,
    textTransform: look.transform,
    ...(look.glow
      ? {
          textShadowColor: alpha(ink, LABEL_ALPHA.glow),
          textShadowOffset: { width: 0, height: 0 },
          textShadowRadius: LABEL_GLOW_BLUR,
        }
      : null),
  };
}

export function labelHelperStyle(theme: UiTheme, error: boolean): TextStyle {
  return {
    ...muiTypeStyle(theme, 'caption', LABEL_HELPER.fontSize),
    color: error ? theme.palette.danger.main : theme.palette.text.secondary,
    marginTop: theme.spacing(LABEL_HELPER.marginTopUnits),
  };
}
