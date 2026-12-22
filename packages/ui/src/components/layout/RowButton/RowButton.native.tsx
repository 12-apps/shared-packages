import * as React from 'react';
import { Pressable, type ViewStyle } from 'react-native';

import type { RowButtonProps } from './RowButton.types.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';
import { nativeBoxLayout, resolveBoxLayout, splitBoxProps } from '../Box/box-layout';

/** The wash over a row while a finger is down: the web's hover ground, none while disabled or `plain`. */
export function rowPressWash(theme: UiTheme, down: boolean, disabled: boolean | undefined, plain: boolean | undefined): ViewStyle | null {
  return down && !disabled && !plain ? { backgroundColor: theme.palette.action.hover } : null;
}

/**
 * The native `RowButton`: a `Pressable` laid out with `Box`'s resolver, the
 * hover wash drawn while pressed (a touch screen has no hover).
 */
export const RowButton: React.FC<RowButtonProps> = ({ onClick, disabled, pressed, plain, children, 'aria-label': label, ...props }) => {
  const theme = useUiTheme();
  const { layout } = splitBoxProps(props);
  const resolved = nativeBoxLayout(resolveBoxLayout(layout, theme));
  return (
    <Pressable
      role="button"
      aria-label={label}
      // React Native reads no `aria-pressed` (react-native-web writes it for the browser): a device
      // announces the toggle's state from `aria-selected` (accessibilityState.selected).
      aria-pressed={pressed}
      aria-selected={pressed}
      aria-disabled={disabled ? true : undefined}
      disabled={disabled}
      onPress={onClick}
      testID={resolveTestId(layout)}
      style={({ pressed: down }) => [resolved as ViewStyle, rowPressWash(theme, down, disabled, plain)]}
    >
      {children}
    </Pressable>
  );
};

(RowButton as InlineLevel).inlineLevel = false;
