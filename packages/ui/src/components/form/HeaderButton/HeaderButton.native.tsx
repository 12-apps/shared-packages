import * as React from 'react';
import { Text, View, type TextStyle } from 'react-native';

import { Button } from '../Button/Button.native';
import type { ButtonVariant } from '../Button/Button.base';
import { BUTTON_FONT_WEIGHT, BUTTON_LINE_HEIGHT } from '../Button/Button.metrics';
import type { InlineLevel } from '../../../platform/inline-level';
import { useBreakpointDown } from '../../../provider/use-breakpoint.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { fieldHeightPx } from '../../../tokens/field-height.core';
import type { UiTheme } from '../../../tokens/theme';
import type { ColorValue } from '../../../tokens/vocabulary';
import {
  HEADER_BUTTON_COLLAPSE_BELOW,
  HEADER_BUTTON_DISABLED_ICON_OPACITY,
  HEADER_BUTTON_FONT_SIZE,
  HEADER_BUTTON_GAP_UNITS,
  HEADER_BUTTON_MIN_TAP,
  HEADER_BUTTON_PADDING_UNITS,
} from './HeaderButton.metrics';
import type { HeaderButtonColor, HeaderButtonProps, HeaderButtonVariant } from './HeaderButton.types.native';

const VARIANTS: Record<HeaderButtonVariant, ButtonVariant> = { contained: 'solid', outlined: 'outline', text: 'text' };

/** MUI's names in the house vocabulary; `inherit` takes the neutral paint. */
const COLORS: Record<HeaderButtonColor, ColorValue> = {
  inherit: 'neutral',
  primary: 'primary',
  secondary: 'secondary',
  success: 'success',
  error: 'danger',
  info: 'info',
  warning: 'warning',
};

/**
 * The label of a `text` button that inherits: the page's own ink, which the
 * native `Button` has no colour for (its neutral is a grey).
 */
function InheritedLabel({ theme, disabled, children }: { theme: UiTheme; disabled: boolean | undefined; children: React.ReactNode }): React.JSX.Element {
  const style: TextStyle = {
    color: disabled ? theme.palette.action.disabled : theme.palette.text.primary,
    fontFamily: theme.typography.fontFamily,
    fontSize: HEADER_BUTTON_FONT_SIZE,
    lineHeight: HEADER_BUTTON_FONT_SIZE * BUTTON_LINE_HEIGHT,
    fontWeight: String(BUTTON_FONT_WEIGHT) as TextStyle['fontWeight'],
  };
  return (
    <Text numberOfLines={1} style={style}>
      {children}
    </Text>
  );
}

/** The text of a label made only of strings and numbers, for the name. */
const nameOf = (text: React.ReactNode): string | undefined => {
  const parts = React.Children.toArray(text);
  const textual = parts.length > 0 && parts.every((part) => typeof part === 'string' || typeof part === 'number');
  return textual ? parts.join('') : undefined;
};

/**
 * The native page-header action: icon and label from the `md` breakpoint up,
 * the icon alone below it, named `text` either way.
 */
export function HeaderButton({
  text,
  icon,
  variant = 'contained',
  color = 'primary',
  disabled,
  onClick,
  dataTestId,
}: HeaderButtonProps): React.JSX.Element {
  const theme = useUiTheme();
  const collapsed = useBreakpointDown(HEADER_BUTTON_COLLAPSE_BELOW);
  const tap = Math.max(HEADER_BUTTON_MIN_TAP, fieldHeightPx(theme.fieldHeight, 'md'));
  const padding = theme.spacing(HEADER_BUTTON_PADDING_UNITS[collapsed ? 'collapsed' : 'expanded']);
  const inherited = color === 'inherit' && variant === 'text';
  const label = inherited ? (
    <InheritedLabel theme={theme} disabled={disabled}>
      {text}
    </InheritedLabel>
  ) : (
    text
  );
  return (
    <Button
      variant={VARIANTS[variant]}
      color={COLORS[color]}
      icon={disabled ? <View style={{ opacity: HEADER_BUTTON_DISABLED_ICON_OPACITY }}>{icon}</View> : icon}
      disabled={disabled}
      onClick={onClick}
      dataTestId={dataTestId}
      aria-label={nameOf(text)}
      minTapHeight={HEADER_BUTTON_MIN_TAP}
      style={{ minWidth: tap, paddingHorizontal: padding, gap: theme.spacing(HEADER_BUTTON_GAP_UNITS) }}
    >
      {collapsed ? undefined : label}
    </Button>
  );
}

HeaderButton.displayName = 'HeaderButton';
(HeaderButton as InlineLevel).inlineLevel = true;
