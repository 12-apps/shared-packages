'use client';

import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import Typography from '@mui/material/Typography/index.js';
import { alpha, styled } from '@mui/material/styles/index.js';
import React from 'react';

import {
  CAPTION_FONT_SIZE,
  CAPTION_LETTER_SPACING_EM,
  CODE_BACKGROUND_ALPHA,
  CODE_BORDER_ALPHA,
  CODE_FONT_SIZE,
  CODE_PADDING,
  CODE_RADIUS_FACTOR,
  FIGURE_DEFAULT_WEIGHT,
  FIGURE_FONT_SIZE,
  FIGURE_LINE_HEIGHT,
  HEADING_DEFAULT_WEIGHT,
  HEADING_LETTER_SPACING_EM,
  OVERLINE_DEFAULT_WEIGHT,
  OVERLINE_FONT_SIZE,
  OVERLINE_LETTER_SPACING_EM,
  TEXT_WEIGHTS,
  textStepOf,
} from './Text.metrics';
import { inkOf } from './Text.ink';
import type { TextBelow, TextFamily, TextProps, TextSize } from './Text.types';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { inLine, useWordsAround } from '../../../platform/words-around';
import type { ColorValue } from '../../../tokens/scales';
import { rem, rems } from '../../../tokens/relative';
import type { UiTypeStep } from '../../../tokens/theme';
import { belowQuery } from '../../layout/Box/box-query';

/** The MUI palette entry behind a role colour; `danger` is MUI's `error`. */
const ROLE_KEY: Record<Exclude<ColorValue, 'neutral' | 'secondary'>, 'primary' | 'success' | 'warning' | 'info' | 'error'> = {
  primary: 'primary',
  success: 'success',
  warning: 'warning',
  info: 'info',
  danger: 'error',
};

// Exhaustive over ColorValue on purpose. It was a partial `Record<string, …>`
// with a silent `|| text.primary` fallback, so `info` — accepted by the type
// — rendered as ordinary body text. Typing the key means a colour added to
// the vocabulary cannot reach here without a home. The step is `Text.ink.ts`'s,
// which the native Text reads too.
const getColorFromTheme = (theme: Theme, { color = 'neutral', ink = 'main', variant, fade }: TextLook): string => {
  const { mode, text, background, action } = theme.palette;
  const role = color === 'neutral' || color === 'secondary' ? undefined : theme.palette[ROLE_KEY[color]];
  return inkOf(color, ink, {
    mode, text, paper: background.paper, page: background.default, role, washes: [action.hover, action.selected], theme,
    quiet: variant === 'caption' && (fade ?? theme.captionFade) !== false,
    under: variant === 'code' ? codeGround(theme) : undefined,
  });
};

/** The wash a `code` text paints under itself. */
const codeGround = (theme: Theme): string => alpha(theme.palette.primary.main, CODE_BACKGROUND_ALPHA);

// Derived from the shared metrics, not restated: the native `Text` reads the
// same table, so the two renderers cannot disagree on a size. A px size is
// its own step. The table keeps the design px; the size is converted where it
// is read.
// A size off the scale from an untyped caller draws nothing of its own, as it always has.
const stepFor = (size: TextSize | undefined): UiTypeStep | undefined =>
  (textStepOf(size ?? 'md') as UiTypeStep | undefined);

const fontSizeFor = (theme: Theme, size: TextSize | undefined): string | undefined => {
  const drawnAt = stepFor(size)?.fontSize;
  return drawnAt === undefined ? undefined : rem(theme, drawnAt);
};

const WEIGHT_MAP: Record<string, number> = TEXT_WEIGHTS;

/**
 * What the styles read: the props of `Text` that draw, by their own names but
 * for `size`. It travels as `textStep`: a type step, or a design px, which the
 * styles turn into rem, never a length they write as it came.
 */
type TextLook = { textStep?: TextSize } & Pick<
  TextProps,
  | 'variant' | 'color' | 'ink' | 'noWrap' | 'wrapAnywhere' | 'preserveLines' | 'weight' | 'italic' | 'underline'
  | 'strikethrough' | 'fade' | 'align' | 'family' | 'tabularNums' | 'tracking' | 'lineHeight' | 'truncate' | 'lines'
  | 'balance' | 'transition' | 'below'
>;

// underline and strikethrough combine into one declaration rather than one
// winning over the other.
const decorationFor = (underline?: boolean, strikethrough?: boolean): string =>
  [underline && 'underline', strikethrough && 'line-through'].filter(Boolean).join(' ') || 'none';

/** One line wins over the text's own lines. */
const whiteSpaceOf = ({ noWrap, preserveLines }: TextLook): CSSObject | false | undefined =>
  noWrap ? { whiteSpace: 'nowrap' } : preserveLines && { whiteSpace: 'pre-wrap' };

/** A variant's styles: the font size is always the rem string, never a number. */
type VariantStyles = CSSObject & { fontSize?: string };

const baseTextStyles = (theme: Theme, a: TextLook): VariantStyles => ({
  color: getColorFromTheme(theme, a),
  ...whiteSpaceOf(a),
  overflowWrap: a.wrapAnywhere === true ? 'anywhere' : a.wrapAnywhere || undefined,
  fontSize: fontSizeFor(theme, a.textStep),
  lineHeight: a.lineHeight ?? stepFor(a.textStep)?.lineHeight,
  fontWeight: WEIGHT_MAP[a.weight ?? 'normal'],
  fontStyle: a.italic ? 'italic' : 'normal',
  textDecoration: decorationFor(a.underline, a.strikethrough),
  transition: a.transition ?? 'all 0.2s ease',
});

// Captions and code shrink relative to the body scale, but only at the default
// size — an explicit size wins.
const sizeOverride = (
  theme: Theme,
  size: TextSize | undefined,
  atDefault: number,
): string | undefined =>
  (size ?? 'md') === 'md' ? rem(theme, atDefault) : fontSizeFor(theme, size);

/** A variant's own weight, until the caller asks for another. */
const weightOver = (weight: string | undefined, atDefault: number): number | undefined =>
  !weight || weight === 'normal' ? atDefault : WEIGHT_MAP[weight];

const textVariantStyles = (theme: Theme, a: TextLook, base: VariantStyles): VariantStyles => {
  switch (a.variant) {
    case 'heading':
      return {
        ...base,
        fontFamily: theme.typography.h4.fontFamily,
        fontWeight: weightOver(a.weight, HEADING_DEFAULT_WEIGHT),
        letterSpacing: `${HEADING_LETTER_SPACING_EM}em`,
      };
    case 'caption':
      return {
        ...base,
        fontSize: sizeOverride(theme, a.textStep, CAPTION_FONT_SIZE),
        letterSpacing: `${CAPTION_LETTER_SPACING_EM}em`,
      };
    case 'overline':
      return {
        ...base,
        fontSize: sizeOverride(theme, a.textStep, OVERLINE_FONT_SIZE),
        fontWeight: weightOver(a.weight, OVERLINE_DEFAULT_WEIGHT),
        textTransform: 'uppercase',
        letterSpacing: `${OVERLINE_LETTER_SPACING_EM}em`,
      };
    case 'figure':
      return {
        ...base,
        fontFamily: theme.typography.body1.fontFamily,
        fontSize: sizeOverride(theme, a.textStep, FIGURE_FONT_SIZE),
        lineHeight: a.lineHeight ?? FIGURE_LINE_HEIGHT,
        fontWeight: weightOver(a.weight, FIGURE_DEFAULT_WEIGHT),
      };
    case 'code':
      return {
        ...base,
        fontFamily: 'Monaco, Menlo, "Ubuntu Mono", "Courier New", monospace',
        fontSize: sizeOverride(theme, a.textStep, CODE_FONT_SIZE),
        backgroundColor: codeGround(theme),
        padding: rems(theme, CODE_PADDING.vertical, CODE_PADDING.horizontal),
        borderRadius: theme.shape.borderRadius * CODE_RADIUS_FACTOR,
        border: `1px solid ${alpha(theme.palette.primary.main, CODE_BORDER_ALPHA)}`,
      };
    default:
      return { ...base, fontFamily: theme.typography.body1.fontFamily };
  }
};

/**
 * `below`: one container query holding the size and line height the variant
 * draws at `below.size`, so the text under the width is the text that `size`
 * would have drawn. Unset writes no rule.
 */
const belowStyles = (theme: Theme, a: TextLook, below: TextBelow | undefined): CSSObject => {
  if (below === undefined) return {};
  const narrow = { ...a, textStep: below.size };
  const { fontSize, lineHeight } = textVariantStyles(theme, narrow, baseTextStyles(theme, narrow));
  return { [belowQuery(theme, below)]: { fontSize, lineHeight } };
};

/** `family`: unset declares nothing, so the variant's own font stands. */
const familyStyles = (family: TextFamily | undefined): CSSObject => (family === 'mono' ? { fontFamily: 'monospace' } : {});

/**
 * `truncate`: one line, cut with an ellipsis at the box's edge. An ellipsis
 * needs a box of its own to overflow, which the default `<span>` is not.
 */
const TRUNCATE: CSSObject = { display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 };

/** A whole number of lines from 1; anything else clamps nothing. */
const clampLinesOf = (lines: number | undefined): number | undefined =>
  lines !== undefined && Number.isInteger(lines) && lines >= 1 ? lines : undefined;

/**
 * `lines`: at most `n` lines, the last cut with an ellipsis. The clamp needs
 * the legacy flexbox block every engine still honours it on; `truncate` (one
 * line) wins over it.
 */
const clampOf = (lines: number): CSSObject => ({
  display: '-webkit-box',
  WebkitBoxOrient: 'vertical',
  WebkitLineClamp: String(lines),
  overflow: 'hidden',
  minWidth: 0,
});

/** `tabularNums`, `tracking`, `truncate` and `lines`: unset declares nothing, so the variant's own value stands. */
const lineStyles = ({ tabularNums, tracking, truncate, lines: asked }: TextLook): CSSObject => {
  const lines = truncate ? undefined : clampLinesOf(asked);
  return {
    ...(tabularNums && { fontVariantNumeric: 'tabular-nums' }),
    ...(tracking === undefined ? {} : { letterSpacing: `${tracking}em` }),
    ...(truncate && TRUNCATE),
    ...(lines === undefined ? {} : clampOf(lines)),
  };
};

/**
 * `balance`: a browser balances only a block container. Skipped on a one-line
 * text, because the `text-wrap` shorthand resets the wrap mode that
 * `white-space: nowrap` set and would let the line wrap again.
 */
const balanceStyles = (a: TextLook): CSSObject =>
  a.balance && !a.noWrap && !a.truncate ? { display: 'block', textWrap: 'balance' } : {};

// Every value the styles read travels in one prop, so only one name is kept
// off the element and none of them can reach it.
const StyledText = styled(Typography, { shouldForwardProp: (prop) => prop !== 'look' })<{ look: TextLook }>(({ theme, look }) => {
  const { align } = look;
  // CSS's own `start` and `end`; unset declares nothing, so the line inherits.
  // Alignment is a property of a line box, which the default `<span>` does not
  // own, so an aligned Text is a block of its own — as the native Text is.
  const aligned = align ? { display: 'block', textAlign: align } : {};
  return {
    ...textVariantStyles(theme, look, baseTextStyles(theme, look)),
    ...familyStyles(look.family),
    ...aligned,
    ...balanceStyles(look),
    ...lineStyles(look),
    ...belowStyles(theme, look, look.below),
  };
});

export const Text = React.forwardRef<HTMLElement, TextProps>(
  (given, ref) => {
    const around = useWordsAround();
    const {
      variant = 'body',
      color = around.color ?? 'neutral',
      size = 'md',
      below,
      weight = 'normal',
      family,
      as = 'span',
      italic = false,
      underline = false,
      strikethrough = false,
      fade,
      align = around.align,
      ink = around.ink,
      preserveLines,
      tabularNums,
      tracking,
      lineHeight,
      truncate,
      lines,
      // Its own lines are what a `Text` says about where they break.
      noWrap = preserveLines || lines !== undefined ? undefined : around.noWrap,
      wrapAnywhere = around.wrapAnywhere,
      balance,
      transition,
      children,
      ...others
    } = given;
    // `testID` and `dataTestId` are the shared contract's spellings; the DOM
    // wants `data-testid`, and must not see the other two as attributes.
    const testId = resolveTestId(others);
    const props = withoutTestIdProps(others);
    return (
      <StyledText
        ref={ref}
        data-testid={testId}
        look={{
          variant, color, ink, noWrap, wrapAnywhere, preserveLines, textStep: size, weight, italic, underline, strikethrough, fade,
          align, family, tabularNums, tracking, lineHeight, truncate, lines, balance, transition, below,
        }}
        {...(as && { as })}
        {...props}
      >
        {inLine(around, children)}
      </StyledText>
    );
  },
);

Text.displayName = 'Text';