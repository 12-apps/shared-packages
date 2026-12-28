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
import type { TextAlign, TextBelow, TextFamily, TextInk, TextProps, TextSize } from './Text.types';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import type { ColorValue } from '../../../tokens/scales';
import { rem, rems } from '../../../tokens/relative';
import type { UiTypeStep } from '../../../tokens/theme';
import { belowQuery } from '../../layout/Box/box-below-query';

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
const getColorFromTheme = (theme: Theme, a: TextStyleArgs): string => {
  const { mode, text, background, action } = theme.palette;
  const color = a.customColor ?? 'neutral';
  const role = color === 'neutral' || color === 'secondary' ? undefined : theme.palette[ROLE_KEY[color]];
  return inkOf(color, a.customInk ?? 'main', {
    mode, text, paper: background.paper, page: background.default, role, washes: [action.hover, action.selected], theme,
    quiet: a.customVariant === 'caption' && a.fade !== false,
    under: a.customVariant === 'code' ? codeGround(theme) : undefined,
  });
};

/** The wash a `code` text paints under itself. */
const codeGround = (theme: Theme): string => alpha(theme.palette.primary.main, CODE_BACKGROUND_ALPHA);

// Derived from the shared metrics, not restated: the native `Text` reads the
// same table, so the two renderers cannot disagree on a size. A px size is
// its own step. The table keeps the design px; the size is converted where it
// is read.
// A size off the scale from an untyped caller draws nothing of its own, as it always has.
const stepFor = (customSize: TextSize | undefined): UiTypeStep | undefined =>
  (textStepOf(customSize ?? 'md') as UiTypeStep | undefined);

const fontSizeFor = (theme: Theme, customSize: TextSize | undefined): string | undefined => {
  const drawnAt = stepFor(customSize)?.fontSize;
  return drawnAt === undefined ? undefined : rem(theme, drawnAt);
};

const WEIGHT_MAP: Record<string, number> = TEXT_WEIGHTS;

interface TextStyleArgs {
  theme: Theme;
  customVariant?: string;
  customColor?: ColorValue;
  customInk?: TextInk;
  noWrap?: boolean;
  wrapAnywhere?: boolean;
  preserveLines?: boolean;
  customTransition?: 'none';
  customSize?: TextSize;
  customWeight?: string;
  customLineHeight?: number;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  fade?: boolean;
}

// underline and strikethrough combine into one declaration rather than one
// winning over the other.
const decorationFor = (underline?: boolean, strikethrough?: boolean): string =>
  [underline && 'underline', strikethrough && 'line-through'].filter(Boolean).join(' ') || 'none';

/** One line wins over the text's own lines. */
const whiteSpaceOf = ({ noWrap, preserveLines }: TextStyleArgs): CSSObject => {
  if (noWrap) return { whiteSpace: 'nowrap' };
  return preserveLines ? { whiteSpace: 'pre-wrap' } : {};
};

const baseTextStyles = (theme: Theme, a: TextStyleArgs): CSSObject => ({
  color: getColorFromTheme(theme, a),
  ...whiteSpaceOf(a),
  ...(a.wrapAnywhere ? { overflowWrap: 'anywhere' } : {}),
  fontSize: fontSizeFor(theme, a.customSize),
  lineHeight: a.customLineHeight ?? stepFor(a.customSize)?.lineHeight,
  fontWeight: WEIGHT_MAP[a.customWeight ?? 'normal'],
  fontStyle: a.italic ? 'italic' : 'normal',
  textDecoration: decorationFor(a.underline, a.strikethrough),
  transition: a.customTransition ?? 'all 0.2s ease',
});

// Captions and code shrink relative to the body scale, but only at the default
// size — an explicit size wins.
const sizeOverride = (
  theme: Theme,
  customSize: TextSize | undefined,
  atDefault: number,
): string | undefined =>
  (customSize ?? 'md') === 'md' ? rem(theme, atDefault) : fontSizeFor(theme, customSize);

/** A variant's own weight, until the caller asks for another. */
const weightOver = (weight: string | undefined, atDefault: number): number | undefined =>
  (weight ?? 'normal') === 'normal' ? atDefault : WEIGHT_MAP[weight ?? 'normal'];

const textVariantStyles = (theme: Theme, a: TextStyleArgs, base: CSSObject): CSSObject => {
  switch (a.customVariant) {
    case 'heading':
      return {
        ...base,
        fontFamily: theme.typography.h4.fontFamily,
        fontWeight: weightOver(a.customWeight, HEADING_DEFAULT_WEIGHT),
        letterSpacing: `${HEADING_LETTER_SPACING_EM}em`,
      };
    case 'caption':
      return {
        ...base,
        fontSize: sizeOverride(theme, a.customSize, CAPTION_FONT_SIZE),
        letterSpacing: `${CAPTION_LETTER_SPACING_EM}em`,
      };
    case 'overline':
      return {
        ...base,
        fontSize: sizeOverride(theme, a.customSize, OVERLINE_FONT_SIZE),
        fontWeight: weightOver(a.customWeight, OVERLINE_DEFAULT_WEIGHT),
        textTransform: 'uppercase',
        letterSpacing: `${OVERLINE_LETTER_SPACING_EM}em`,
      };
    case 'figure':
      return {
        ...base,
        fontFamily: theme.typography.body1.fontFamily,
        fontSize: sizeOverride(theme, a.customSize, FIGURE_FONT_SIZE),
        lineHeight: a.customLineHeight ?? FIGURE_LINE_HEIGHT,
        fontWeight: weightOver(a.customWeight, FIGURE_DEFAULT_WEIGHT),
      };
    case 'code':
      return {
        ...base,
        fontFamily: 'Monaco, Menlo, "Ubuntu Mono", "Courier New", monospace',
        fontSize: sizeOverride(theme, a.customSize, CODE_FONT_SIZE),
        backgroundColor: codeGround(theme),
        padding: rems(theme, CODE_PADDING.vertical, CODE_PADDING.horizontal),
        borderRadius: theme.shape.borderRadius * CODE_RADIUS_FACTOR,
        border: `1px solid ${alpha(theme.palette.primary.main, CODE_BORDER_ALPHA)}`,
      };
    default:
      return { ...base, fontFamily: theme.typography.body1.fontFamily };
  }
};

/** What `below` re-declares: the two values a variant draws from its size, already in rem. */
const BELOW_KEYS = new Set(['fontSize', 'lineHeight']);

/**
 * `below`: one container query holding the size and line height the variant
 * draws at `below.size`, so the text under the width is the text that `size`
 * would have drawn. Unset writes no rule.
 */
const belowStyles = (theme: Theme, a: TextStyleArgs, below: TextBelow | undefined): CSSObject => {
  if (below === undefined) return {};
  const narrow = { ...a, customSize: below.size };
  const drawn = Object.entries(textVariantStyles(theme, narrow, baseTextStyles(theme, narrow)));
  return { [belowQuery(theme, below)]: Object.fromEntries(drawn.filter(([key]) => BELOW_KEYS.has(key))) };
};

/** `family`: unset declares nothing, so the variant's own font stands. */
const familyStyles = (family: TextFamily | undefined): CSSObject => (family === 'mono' ? { fontFamily: 'monospace' } : {});

interface LineArgs {
  customTabularNums?: boolean;
  customTracking?: number;
  customTruncate?: boolean;
  customLines?: number;
}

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
const lineStyles = ({ customTabularNums, customTracking, customTruncate, customLines }: LineArgs): CSSObject => {
  const lines = customTruncate ? undefined : clampLinesOf(customLines);
  return {
    ...(customTabularNums ? { fontVariantNumeric: 'tabular-nums' } : {}),
    ...(customTracking === undefined ? {} : { letterSpacing: `${customTracking}em` }),
    ...(customTruncate ? TRUNCATE : {}),
    ...(lines === undefined ? {} : clampOf(lines)),
  };
};

/**
 * `balance`: a browser balances only a block container. Skipped on a one-line
 * text, because the `text-wrap` shorthand resets the wrap mode that
 * `white-space: nowrap` set and would let the line wrap again.
 */
const balanceStyles = (a: { customBalance?: boolean; noWrap?: boolean; customTruncate?: boolean }): CSSObject =>
  a.customBalance && !a.noWrap && !a.customTruncate ? { display: 'block', textWrap: 'balance' } : {};

const StyledText = styled(Typography, {
  shouldForwardProp: (prop) =>
    ![
      'customVariant',
      'customColor',
      'customInk',
      'noWrap',
      'wrapAnywhere',
      'preserveLines',
      'customSize',
      'customWeight',
      'italic',
      'underline',
      'strikethrough',
      'fade',
      'customAlign',
      'customFamily',
      'customTabularNums',
      'customTracking',
      'customLineHeight',
      'customTruncate',
      'customLines',
      'customBalance',
      'customTransition',
      'customBelow',
    ].includes(prop as string),
})<{
  customVariant?: string;
  customColor?: ColorValue;
  customInk?: TextInk;
  noWrap?: boolean;
  wrapAnywhere?: boolean;
  preserveLines?: boolean;
  customSize?: TextSize;
  customWeight?: string;
  customLineHeight?: number;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  fade?: boolean;
  customAlign?: TextAlign;
  customFamily?: TextFamily;
  customTabularNums?: boolean;
  customTracking?: number;
  customTruncate?: boolean;
  customLines?: number;
  customBalance?: boolean;
  customTransition?: 'none';
  customBelow?: TextBelow;
}>((args) => {
  const { theme, customAlign } = args;
  // CSS's own `start` and `end`; unset declares nothing, so the line inherits.
  // Alignment is a property of a line box, which the default `<span>` does not
  // own, so an aligned Text is a block of its own — as the native Text is.
  const aligned = customAlign ? { display: 'block', textAlign: customAlign } : {};
  return {
    ...textVariantStyles(theme, args, baseTextStyles(theme, args)),
    ...familyStyles(args.customFamily),
    ...aligned,
    ...balanceStyles(args),
    ...lineStyles(args),
    ...belowStyles(theme, args, args.customBelow),
  };
});

export const Text = React.forwardRef<HTMLElement, TextProps>(
  (
    {
      variant = 'body',
      color = 'neutral',
      size = 'md',
      below,
      weight = 'normal',
      family,
      as = 'span',
      italic = false,
      underline = false,
      strikethrough = false,
      fade,
      align,
      ink,
      noWrap,
      wrapAnywhere,
      preserveLines,
      tabularNums,
      tracking,
      lineHeight,
      truncate,
      lines,
      balance,
      transition,
      children,
      ...others
    },
    ref,
  ) => {
    // `testID` and `dataTestId` are the shared contract's spellings; the DOM
    // wants `data-testid`, and must not see the other two as attributes.
    const testId = resolveTestId(others);
    const props = withoutTestIdProps(others);
    return (
      <StyledText
        ref={ref}
        data-testid={testId}
        customVariant={variant}
        customColor={color}
        customInk={ink}
        noWrap={noWrap}
        wrapAnywhere={wrapAnywhere}
        preserveLines={preserveLines}
        customSize={size}
        customWeight={weight}
        italic={italic}
        underline={underline}
        strikethrough={strikethrough}
        fade={fade}
        customAlign={align}
        customFamily={family}
        customTabularNums={tabularNums}
        customTracking={tracking}
        customLineHeight={lineHeight}
        customTruncate={truncate}
        customLines={lines}
        customBalance={balance}
        customTransition={transition}
        customBelow={below}
        {...(as && { as })}
        {...props}
      >
        {children}
      </StyledText>
    );
  },
);

Text.displayName = 'Text';