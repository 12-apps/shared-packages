'use client';

import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import Typography from '@mui/material/Typography/index.js';
import { alpha, styled, useTheme } from '@mui/material/styles/index.js';
import React from 'react';

import {
  CAPTION_FONT_SIZE,
  CAPTION_LETTER_SPACING_EM,
  CAPTION_OPACITY,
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
import { heldOnFill, inkOf, isStep, typedInk } from './Text.ink';
import type { TextAlign, TextFamily, TextInk, TextProps, TextSize } from './Text.types';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { useHeldRoot } from '../../../provider/PageTheme';
import { useRoleFill } from '../../../provider/role-fill-context';
import { tintOf } from '../../../tokens/declared-role';
import { pageAround } from '../../../tokens/page-around';
import { stepAsText } from '../../../tokens/palette-role';
import { askedOn, inkOnRoleFill, type RoleFill } from '../../../tokens/role-fill';
import type { ColorValue } from '../../../tokens/scales';
import { rem, rems } from '../../../tokens/relative';
import type { UiTypeStep } from '../../../tokens/theme';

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
const getColorFromTheme = (theme: Theme, color: ColorValue, ink: TextInk = 'main'): string => {
  const role = color === 'neutral' || color === 'secondary' ? undefined : theme.palette[ROLE_KEY[color]];
  const drawn = inkOf(color, ink, { mode: theme.palette.mode, text: theme.palette.text, paper: theme.palette.background.paper, page: theme.palette.background.default, role });
  return role && isStep(ink) ? stepAsText(theme, drawn) : drawn;
};

/** {@link getColorFromTheme}, and on a Box a role fills the ink that holds there ({@link inkOnRoleFill}). */
const colorOn = (theme: Theme, fill: RoleFill | null | undefined, color: ColorValue, ink: TextInk = 'main'): string => {
  const drawn = getColorFromTheme(theme, color, ink);
  if (!fill || !heldOnFill(ink)) return drawn;
  const { palette } = pageAround(theme) ?? theme;
  const role = color === 'neutral' || color === 'secondary' ? undefined : palette[ROLE_KEY[color]];
  return inkOnRoleFill(theme, fill, drawn, typedInk(color, ink, palette, role), askedOn(theme).text);
};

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
  customFill?: RoleFill | null;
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
  color: colorOn(theme, a.customFill, a.customColor ?? 'neutral', a.customInk),
  ...whiteSpaceOf(a),
  ...(a.wrapAnywhere ? { overflowWrap: 'anywhere' } : {}),
  fontSize: fontSizeFor(theme, a.customSize),
  lineHeight: a.customLineHeight ?? stepFor(a.customSize)?.lineHeight,
  fontWeight: WEIGHT_MAP[a.customWeight ?? 'normal'],
  fontStyle: a.italic ? 'italic' : 'normal',
  textDecoration: decorationFor(a.underline, a.strikethrough),
  transition: 'all 0.2s ease',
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
        opacity: a.fade === false ? 1 : CAPTION_OPACITY,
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
        backgroundColor: alpha(tintOf(theme.palette.primary), CODE_BACKGROUND_ALPHA),
        padding: rems(theme, CODE_PADDING.vertical, CODE_PADDING.horizontal),
        borderRadius: theme.shape.borderRadius * CODE_RADIUS_FACTOR,
        border: `1px solid ${alpha(theme.palette.primary.main, CODE_BORDER_ALPHA)}`,
      };
    default:
      return { ...base, fontFamily: theme.typography.body1.fontFamily };
  }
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
      'customFill',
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
    ].includes(prop as string),
})<{
  customVariant?: string;
  customColor?: ColorValue;
  customInk?: TextInk;
  customFill?: RoleFill | null;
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
  };
});

/**
 * Body ink nobody chose, and `onFill`: a filled Button or Badge around it writes in its own ink instead, the one held on its fill.
 * A colour of the page is named too: a bar or a bubble of another colour picks a shade that reads there (`wordsOn`).
 */
const pageMark = (color: NonNullable<TextProps['color']>, ink: TextProps['ink'], props: object): { 'data-page-ink'?: string; 'data-on-ground'?: string } => {
  if ('className' in props || 'sx' in props) return {};
  if (ink !== undefined) return ink === 'onFill' ? { 'data-page-ink': 'on-fill' } : {};
  return color === 'neutral' ? { 'data-page-ink': '' } : { 'data-on-ground': color.replace('secondary', '') };
};

/** `onFill` is written on a Box of the role, and on a gradient Card that Box paints the role as typed: no held theme. */
function useTextRoot(ink: TextProps['ink']): ReturnType<typeof useHeldRoot> | Record<string, never> {
  const held = useHeldRoot();
  return ink === 'onFill' ? {} : held;
}

export const Text = React.forwardRef<HTMLElement, TextProps>(
  (
    {
      variant = 'body',
      color = 'neutral',
      size = 'md',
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
      children,
      ...others
    },
    ref,
  ) => {
    // `testID` and `dataTestId` are the shared contract's spellings; the DOM
    // wants `data-testid`, and must not see the other two as attributes.
    const testId = resolveTestId(others);
    const held = useTextRoot(ink);
    const fill = useRoleFill(useTheme());
    const props = withoutTestIdProps(others);
    return (
      <StyledText
        ref={ref}
        data-testid={testId}
        {...held}
        {...pageMark(color, ink, props)}
        customVariant={variant}
        customColor={color}
        customInk={ink}
        customFill={fill}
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
        {...(as && { as })}
        {...props}
      >
        {children}
      </StyledText>
    );
  },
);

Text.displayName = 'Text';