import * as React from 'react';
import { Text as RNText, type GestureResponderEvent, type TextStyle } from 'react-native';

import type { HeadingAlign, HeadingWeight } from './Heading.base';
import {
  HEADING_DEFAULT_COLOR,
  HEADING_DEFAULT_LEVEL,
  HEADING_DEFAULT_WEIGHT,
  HEADING_RANK,
  headingGradientStops,
  headingWeight,
  stepOf,
} from './Heading.metrics';
import type { HeadingProps } from './Heading.types.native';
import { NATIVE_TEXT_ALIGN } from '../Text/Text.metrics';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { inLine, useWordsAround } from '../../../platform/words-around';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { HeadingLevel } from '../../../tokens/heading-scale';
import { inkFor, wordOf } from '../../../tokens/ink-for';
import type { UiTheme } from '../../../tokens/theme';
import type { ColorValue } from '../../../tokens/vocabulary';
import type { InlineLevel } from '../../../platform/inline-level';
import { wordHere } from '../../../tokens/words-on-fill';

/** The gradient's first stop, or the web `getColorFromTheme`'s mapping: neutral is body ink, every other colour its slot's main. */
const colorOf = (theme: UiTheme, { color, gradient }: Pick<HeadingStyleArgs, 'color' | 'gradient'>): string => {
  const plain = color === 'neutral' ? { ink: wordHere(theme, 'primary') } : wordOf(theme.palette[color]);
  return inkFor(theme, gradient ? { ink: headingGradientStops(theme, color)[0] } : plain);
};

export interface HeadingStyleArgs {
  /** The step to DRAW — `size ?? level`, already resolved to a name the scale has. */
  size: HeadingLevel;
  color: ColorValue;
  weight: HeadingWeight;
  gradient: boolean;
  align?: HeadingAlign;
}

/**
 * The style the web `headingSx` computes, in absolute numbers. The step comes
 * from the theme's heading scale (`HEADING_SCALE` unless the host built its
 * own), and its `lineHeight` ratio and `letterSpacing` em are multiplied out
 * because React Native has neither unit.
 *
 * `gradient` is the one honest gap: React Native has no `background-clip:
 * text` and no gradient fill in core, so the glyphs take the gradient's first
 * stop as a flat colour — the same choice the native `Button` makes.
 */
export function headingStyle(theme: UiTheme, a: HeadingStyleArgs): TextStyle {
  const step = theme.typography.heading[a.size];
  return {
    fontFamily: theme.typography.fontFamily,
    fontSize: step.fontSize,
    lineHeight: step.fontSize * step.lineHeight,
    letterSpacing: step.letterSpacing === undefined ? undefined : step.letterSpacing * step.fontSize,
    fontWeight: String(headingWeight(a.weight, step.normalWeight)) as TextStyle['fontWeight'],
    color: colorOf(theme, a),
    ...(a.align ? { textAlign: NATIVE_TEXT_ALIGN[a.align] } : {}),
  };
}

export const Heading = React.forwardRef<RNText, HeadingProps>(
  (given, ref) => {
    const around = useWordsAround();
    const {
      level = HEADING_DEFAULT_LEVEL,
      size,
      color = around.color ?? HEADING_DEFAULT_COLOR,
      weight = HEADING_DEFAULT_WEIGHT,
      gradient = false,
      align = around.align,
      children,
      style,
      onClick,
      onPress,
      ...others
    } = given;
    const rest = withoutTestIdProps(others);
    const theme = useUiTheme();
    // The rank is `level`'s; the drawn step is `size`'s, falling back to the
    // rank's — the same two derivations the web makes from the same two props.
    const rank = HEADING_RANK[stepOf(level)];
    const step = stepOf(size ?? level);
    const resolved = React.useMemo(
      () => headingStyle(theme, { size: step, color, weight, gradient, align }),
      [theme, step, color, weight, gradient, align],
    );
    const handlePress =
      onClick || onPress
        ? (event: GestureResponderEvent): void => {
            onClick?.(event);
            onPress?.(event);
          }
        : undefined;

    return (
      <RNText
        ref={ref}
        role="heading"
        aria-level={rank}
        style={[resolved, style]}
        testID={resolveTestId(others)}
        onPress={handlePress}
        {...rest}
      >
        {inLine(around, children)}
      </RNText>
    );
  },
);

Heading.displayName = 'Heading';
(Heading as InlineLevel).inlineLevel = false;
