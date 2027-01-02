import * as React from 'react';
import { Platform, StyleSheet, Text as RNText, type TextStyle } from 'react-native';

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
  NATIVE_TEXT_ALIGN,
  OVERLINE_DEFAULT_WEIGHT,
  OVERLINE_FONT_SIZE,
  OVERLINE_LETTER_SPACING_EM,
  TEXT_WEIGHTS,
  textStepOf,
} from './Text.metrics';
import { inkOf } from './Text.ink';
import type { TextAlign, TextBelow, TextFamily, TextInk, TextProps, TextOwnSize, TextVariant, TextWeight } from './Text.types.native';
import { useBelowHolds } from '../../layout/Box/box-container.native';
import type { RowReadable } from '../../layout/Box/row-fill.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { monoFamily } from '../../../platform/mono-family.native';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { inLine, saidBy, useWordsAround } from '../../../platform/words-around';
import { TextSizeContext, useTextDrawnSize } from '../../../platform/text-size.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { ColorValue } from '../../../tokens/vocabulary';
import { alpha } from '../../../tokens/color';
import type { UiTheme } from '../../../tokens/theme';

/** Same mapping as the web `getColorFromTheme`, through the same `inkOf`: the step is `Text.ink.ts`'s. */
const colorOf = (theme: UiTheme, a: TextStyleArgs): string => {
  const { mode, text, background, action } = theme.palette;
  const role = a.color === 'neutral' || a.color === 'secondary' ? undefined : theme.palette[a.color];
  return inkOf(a.color, a.ink ?? 'main', {
    mode, text, paper: background.paper, page: background.default, role, washes: [action.hover, action.selected], theme,
    quiet: a.variant === 'caption' && (a.fade ?? theme.captionFade) !== false,
    under: a.variant === 'code' ? codeGround(theme) : undefined,
  });
};

/** The wash a `code` text paints under itself. */
const codeGround = (theme: UiTheme): string => alpha(theme.palette.primary.main, CODE_BACKGROUND_ALPHA);

/** React Native wants the weight as a string. */
const weightOf = (weight: number): TextStyle['fontWeight'] => String(weight) as TextStyle['fontWeight'];

/** Captions and code shrink relative to the body scale, but only at the default size. */
const sizeOverride = (size: TextOwnSize, atDefault: number): number =>
  size === 'md' ? atDefault : textStepOf(size).fontSize;

const decoration = (underline: boolean, strikethrough: boolean): TextStyle['textDecorationLine'] => {
  if (underline && strikethrough) return 'underline line-through';
  if (underline) return 'underline';
  return strikethrough ? 'line-through' : 'none';
};

interface TextStyleArgs {
  variant: TextVariant;
  color: ColorValue;
  size: TextOwnSize;
  weight: TextWeight;
  /** Unset keeps the variant's own font. */
  family?: TextFamily;
  /** A ratio of the drawn size; replaces the step's own. */
  lineHeight?: number;
  italic: boolean;
  underline: boolean;
  strikethrough: boolean;
  /** Unset fades a caption, as the web does. */
  fade?: boolean;
  ink?: TextInk;
  align?: TextAlign;
  tabularNums?: boolean;
  /** In em of the drawn size; replaces the variant's tracking. */
  tracking?: number;
}

/**
 * The style the web `Text` computes, in absolute numbers. `lineHeight` and
 * `letterSpacing` are multiplied out here because React Native has no ratio
 * or `em` unit — the web keeps them relative and the browser does this step.
 */
export function textStyle(theme: UiTheme, a: TextStyleArgs): TextStyle {
  const style = variantStyle(theme, a);
  if (a.family === 'mono') style.fontFamily = monoFamily(theme);
  if (a.align) style.textAlign = NATIVE_TEXT_ALIGN[a.align];
  if (a.tabularNums) style.fontVariant = ['tabular-nums'];
  // em has no unit here: multiplied out against the size the variant drew.
  if (a.tracking !== undefined) style.letterSpacing = a.tracking * (style.fontSize ?? textStepOf(a.size).fontSize);
  // A ratio has no unit here either: multiplied out against the size the variant drew.
  if (a.lineHeight !== undefined) style.lineHeight = a.lineHeight * (style.fontSize ?? textStepOf(a.size).fontSize);
  return style;
}

/** A variant's own weight, until the caller asks for another. */
const weightOver = (weight: TextStyleArgs['weight'], atDefault: number): TextStyle['fontWeight'] =>
  weightOf(weight === 'normal' ? atDefault : TEXT_WEIGHTS[weight]);

function variantStyle(theme: UiTheme, a: TextStyleArgs): TextStyle {
  const step = textStepOf(a.size);
  const base: TextStyle = {
    color: colorOf(theme, a),
    fontFamily: theme.typography.fontFamily,
    fontSize: step.fontSize,
    lineHeight: step.fontSize * step.lineHeight,
    fontWeight: weightOf(TEXT_WEIGHTS[a.weight]),
    fontStyle: a.italic ? 'italic' : 'normal',
    textDecorationLine: decoration(a.underline, a.strikethrough),
  };

  switch (a.variant) {
    case 'heading':
      return {
        ...base,
        fontWeight: weightOver(a.weight, HEADING_DEFAULT_WEIGHT),
        letterSpacing: HEADING_LETTER_SPACING_EM * step.fontSize,
      };
    case 'caption': {
      const fontSize = sizeOverride(a.size, CAPTION_FONT_SIZE);
      return {
        ...base,
        fontSize,
        lineHeight: fontSize * step.lineHeight,
        letterSpacing: CAPTION_LETTER_SPACING_EM * fontSize,
      };
    }
    case 'overline': {
      const fontSize = sizeOverride(a.size, OVERLINE_FONT_SIZE);
      return {
        ...base,
        fontSize,
        lineHeight: fontSize * step.lineHeight,
        fontWeight: weightOver(a.weight, OVERLINE_DEFAULT_WEIGHT),
        textTransform: 'uppercase',
        letterSpacing: OVERLINE_LETTER_SPACING_EM * fontSize,
      };
    }
    case 'figure': {
      const fontSize = sizeOverride(a.size, FIGURE_FONT_SIZE);
      return {
        ...base,
        fontSize,
        lineHeight: fontSize * FIGURE_LINE_HEIGHT,
        fontWeight: weightOver(a.weight, FIGURE_DEFAULT_WEIGHT),
      };
    }
    case 'code': {
      const fontSize = sizeOverride(a.size, CODE_FONT_SIZE);
      return {
        ...base,
        fontFamily: monoFamily(theme),
        fontSize,
        lineHeight: fontSize * step.lineHeight,
        backgroundColor: codeGround(theme),
        paddingVertical: CODE_PADDING.vertical,
        paddingHorizontal: CODE_PADDING.horizontal,
        borderRadius: theme.radius.md * CODE_RADIUS_FACTOR,
        borderWidth: 1,
        borderColor: alpha(theme.palette.primary.main, CODE_BORDER_ALPHA),
      };
    }
    default:
      return base;
  }
}

/**
 * `noWrap`: one line, as the web's `white-space: nowrap` keeps it;
 * `truncate`: one line ending in an ellipsis, the web's `text-overflow`;
 * `lines`: at most that many lines ending in an ellipsis, the web's line
 * clamp. `truncate` wins; a `lines` that is not a whole number from 1 clamps nothing.
 */
function lineLimit(
  noWrap: boolean | undefined,
  truncate: boolean | undefined,
  lines: number | undefined,
): { numberOfLines?: number; ellipsizeMode?: 'tail' } {
  if (truncate) return { numberOfLines: 1, ellipsizeMode: 'tail' };
  if (lines !== undefined && Number.isInteger(lines) && lines >= 1) return { numberOfLines: lines, ellipsizeMode: 'tail' };
  return noWrap ? { numberOfLines: 1 } : {};
}

/** The font size a text is written at: the caller's `style` first, then its own, then its step's. */
function writtenSize(style: TextProps['style'], own: TextStyle, size: TextOwnSize): number {
  return StyleSheet.flatten(style)?.fontSize ?? own.fontSize ?? textStepOf(size).fontSize;
}

/** `below`: the size it names while the container measures under its width; otherwise the text's own, or the one said around it. */
function useSizeBelow(asked: TextOwnSize | undefined, below: TextBelow | undefined): TextOwnSize {
  const { size: around = 'md' } = useWordsAround();
  const narrow = useBelowHolds(below);
  return below !== undefined && narrow ? below.size : (asked ?? around);
}

/** The smallest share of its size a fitted line may be drawn at: low enough that no figure is cut before it. */
const FIT_SMALLEST = 0.1;
/**
 * `fitLine`: one line whose font the platform shrinks until it holds the text whole. react-native-web shrinks nothing
 * and would cut the line at its box, so in a browser it has no limit: whole on as many lines as it takes rather than cut on one.
 */
const fittedLine = () => (Platform.OS === 'web' ? {} : ({ numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: FIT_SMALLEST } as const));

export const Text = React.forwardRef<RNText, TextProps>(
  (given, ref) => {
    const around = useWordsAround();
    const {
      variant = 'body',
      // Read below, with what is around.
      color: _color,
      align: _align,
      ink: _ink,
      noWrap: _noWrap,
      size: ownSize,
      below,
      weight = 'normal',
      family,
      italic = false,
      underline = false,
      strikethrough = false,
      fade,
      // React Native breaks a word wider than the line by itself: accepted, never forwarded.
      wrapAnywhere: _wrapAnywhere,
      // React Native always keeps a text's line breaks and indentation: accepted, never forwarded.
      preserveLines: _preserveLines,
      tabularNums,
      tracking,
      lineHeight,
      truncate,
      fitLine,
      lines,
      // A device has no tags: accepted, never forwarded.
      as: _as,
      // React Native balances no lines: accepted, never forwarded.
      balance: _balance,
      // React Native fades no change: accepted, never forwarded.
      transition: _transition,
      children,
      style,
      ...others
    } = given;
    const { color = 'neutral', align, ink, noWrap } = saidBy(given, around);
    const rest = withoutTestIdProps(others);
    const theme = useUiTheme();
    const size = useSizeBelow(ownSize, below);
    const resolved = React.useMemo(
      () => textStyle(theme, { variant, color, size, weight, family, italic, underline, strikethrough, fade, align, ink, tabularNums, tracking, lineHeight }),
      [theme, variant, color, size, weight, family, italic, underline, strikethrough, fade, align, ink, tabularNums, tracking, lineHeight],
    );
    const drawnSize = useTextDrawnSize(writtenSize(style, resolved, size), rest.allowFontScaling, rest.maxFontSizeMultiplier);

    return (
      <TextSizeContext.Provider value={drawnSize}>
        <RNText
          ref={ref}
          style={[resolved, style]}
          testID={resolveTestId(others)}
          role={variant === 'heading' ? 'heading' : undefined}
          {...(fitLine ? fittedLine() : lineLimit(noWrap, truncate, lines))}
          {...rest}
        >
          {inLine(around, children)}
        </RNText>
      </TextSizeContext.Provider>
    );
  },
);

Text.displayName = 'Text';
(Text as RowReadable).rowReadable = true;
/** The tags the web's `as` draws as a block. The native `Text` draws no tag; a screen shared with the web may pass one. */
const BLOCK_TAG = /^(address|article|aside|blockquote|d[dlt]|div|fig(caption|ure)|footer|h[1-6r]|header|li|main|nav|ol|p|pre|section|ul)$/;

// An inline `<span>` on the web, but for the props that make it a block there.
(Text as InlineLevel).inlineLevel = ({ as, display, align, truncate, fitLine, lines, balance, noWrap }) => {
  const clamped = lineLimit(false, false, lines as number | undefined).numberOfLines !== undefined;
  return !(BLOCK_TAG.test(String(as)) || display === 'block' || align || truncate || fitLine || clamped || (balance && !noWrap));
};
