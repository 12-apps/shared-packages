import * as React from 'react';
import { Platform, Text as RNText, type TextStyle } from 'react-native';

import {
  CAPTION_FONT_SIZE,
  CAPTION_LETTER_SPACING_EM,
  CAPTION_OPACITY,
  CODE_BACKGROUND_ALPHA,
  CODE_BORDER_ALPHA,
  CODE_FONT_SIZE,
  CODE_PADDING,
  CODE_RADIUS_FACTOR,
  HEADING_DEFAULT_WEIGHT,
  HEADING_LETTER_SPACING_EM,
  NATIVE_TEXT_ALIGN,
  OVERLINE_DEFAULT_WEIGHT,
  OVERLINE_FONT_SIZE,
  OVERLINE_LETTER_SPACING_EM,
  TEXT_SIZES,
  TEXT_WEIGHTS,
} from './Text.metrics';
import { inkOf } from './Text.ink';
import type { TextAlign, TextInk, TextProps, TextVariant, TextWeight } from './Text.types.native';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';
import { alpha } from '../../../tokens/color';
import type { UiTheme } from '../../../tokens/theme';

/** Same mapping as the web `getColorFromTheme`, through the same `inkOf`: the step is `Text.ink.ts`'s. */
const inkFor = (theme: UiTheme, color: ColorValue, ink: TextInk = 'main'): string => {
  const role = color === 'neutral' || color === 'secondary' ? undefined : theme.palette[color];
  return inkOf(color, ink, { mode: theme.palette.mode, text: theme.palette.text, role });
};

/** React Native wants the weight as a string. */
const weightOf = (weight: number): TextStyle['fontWeight'] => String(weight) as TextStyle['fontWeight'];

/** Captions and code shrink relative to the body scale, but only at the default size. */
const sizeOverride = (size: SizeValue, atDefault: number): number =>
  size === 'md' ? atDefault : TEXT_SIZES[size].fontSize;

const decoration = (underline: boolean, strikethrough: boolean): TextStyle['textDecorationLine'] => {
  if (underline && strikethrough) return 'underline line-through';
  if (underline) return 'underline';
  return strikethrough ? 'line-through' : 'none';
};

interface TextStyleArgs {
  variant: TextVariant;
  color: ColorValue;
  size: SizeValue;
  weight: TextWeight;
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

const monospace = (theme: UiTheme): string | undefined =>
  theme.typography.monospaceFontFamily ?? Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

/**
 * The style the web `Text` computes, in absolute numbers. `lineHeight` and
 * `letterSpacing` are multiplied out here because React Native has no ratio
 * or `em` unit — the web keeps them relative and the browser does this step.
 */
export function textStyle(theme: UiTheme, a: TextStyleArgs): TextStyle {
  const style = variantStyle(theme, a);
  if (a.align) style.textAlign = NATIVE_TEXT_ALIGN[a.align];
  if (a.tabularNums) style.fontVariant = ['tabular-nums'];
  // em has no unit here: multiplied out against the size the variant drew.
  if (a.tracking !== undefined) style.letterSpacing = a.tracking * (style.fontSize ?? TEXT_SIZES[a.size].fontSize);
  return style;
}

function variantStyle(theme: UiTheme, a: TextStyleArgs): TextStyle {
  const step = TEXT_SIZES[a.size];
  const base: TextStyle = {
    color: inkFor(theme, a.color, a.ink),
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
        fontWeight: weightOf(a.weight === 'normal' ? HEADING_DEFAULT_WEIGHT : TEXT_WEIGHTS[a.weight]),
        letterSpacing: HEADING_LETTER_SPACING_EM * step.fontSize,
      };
    case 'caption': {
      const fontSize = sizeOverride(a.size, CAPTION_FONT_SIZE);
      return {
        ...base,
        fontSize,
        lineHeight: fontSize * step.lineHeight,
        opacity: a.fade === false ? 1 : CAPTION_OPACITY,
        letterSpacing: CAPTION_LETTER_SPACING_EM * fontSize,
      };
    }
    case 'overline': {
      const fontSize = sizeOverride(a.size, OVERLINE_FONT_SIZE);
      return {
        ...base,
        fontSize,
        lineHeight: fontSize * step.lineHeight,
        fontWeight: weightOf(a.weight === 'normal' ? OVERLINE_DEFAULT_WEIGHT : TEXT_WEIGHTS[a.weight]),
        textTransform: 'uppercase',
        letterSpacing: OVERLINE_LETTER_SPACING_EM * fontSize,
      };
    }
    case 'code': {
      const fontSize = sizeOverride(a.size, CODE_FONT_SIZE);
      return {
        ...base,
        fontFamily: monospace(theme),
        fontSize,
        lineHeight: fontSize * step.lineHeight,
        backgroundColor: alpha(theme.palette.primary.main, CODE_BACKGROUND_ALPHA),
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

export const Text = React.forwardRef<RNText, TextProps>(
  (
    {
      variant = 'body',
      color = 'neutral',
      size = 'md',
      weight = 'normal',
      italic = false,
      underline = false,
      strikethrough = false,
      fade,
      align,
      ink,
      noWrap,
      // React Native breaks a word wider than the line by itself: accepted, never forwarded.
      wrapAnywhere: _wrapAnywhere,
      tabularNums,
      tracking,
      children,
      style,
      ...others
    },
    ref,
  ) => {
    const rest = withoutTestIdProps(others);
    const theme = useUiTheme();
    const resolved = React.useMemo(
      () => textStyle(theme, { variant, color, size, weight, italic, underline, strikethrough, fade, align, ink, tabularNums, tracking }),
      [theme, variant, color, size, weight, italic, underline, strikethrough, fade, align, ink, tabularNums, tracking],
    );

    return (
      <RNText
        ref={ref}
        style={[resolved, style]}
        testID={resolveTestId(others)}
        role={variant === 'heading' ? 'heading' : undefined}
        // `noWrap`: one line, as the web's `white-space: nowrap` keeps it.
        {...(noWrap ? { numberOfLines: 1 } : {})}
        {...rest}
      >
        {children}
      </RNText>
    );
  },
);

Text.displayName = 'Text';
