import type { TextStyle } from 'react-native';

import type { resolveButtonProps } from './Button.helpers';
import { BUTTON_FONT_WEIGHT, BUTTON_LINE_HEIGHT, BUTTON_SIZES } from './Button.metrics';
import type { ButtonProps } from './Button.types.native';
import type { UiTheme } from '../../../tokens/theme';
import type { SizeValue } from '../../../tokens/vocabulary';

type ResolvedProps = ReturnType<typeof resolveButtonProps<ButtonProps>>;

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
export function labelStyle(theme: UiTheme, props: ResolvedProps, paint: TextStyle, waiting: TextStyle | undefined, fontSize: number | undefined): TextStyle {
  const { size, weight, labelAlign, underline } = props;
  return {
    ...buttonLabelType(theme, size, { weight, labelAlign, fontSize }),
    // `underline` (FUT-6094): the label's own line, in its own (or disabled) ink.
    ...(underline ? { textDecorationLine: 'underline' as const } : null),
    ...paint,
    ...waiting,
  };
}
