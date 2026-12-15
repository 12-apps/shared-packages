import * as React from 'react';
import { Pressable, type ViewStyle } from 'react-native';

import type { RowButtonProps } from './RowButton.types.native';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { nativeBoxLayout, resolveBoxLayout, splitBoxProps } from '../Box/box-layout';

/**
 * The native `RowButton`: a `Pressable` laid out with `Box`'s resolver, the
 * hover wash drawn while pressed (a touch screen has no hover).
 */
export const RowButton: React.FC<RowButtonProps> = ({ onClick, disabled, children, 'aria-label': label, ...props }) => {
  const theme = useUiTheme();
  const { layout } = splitBoxProps(props);
  const resolved = nativeBoxLayout(resolveBoxLayout(layout, theme));
  const pressedWash: ViewStyle = { backgroundColor: theme.palette.action.hover };
  return (
    <Pressable
      role="button"
      aria-label={label}
      aria-disabled={disabled ? true : undefined}
      disabled={disabled}
      onPress={onClick}
      testID={resolveTestId(layout)}
      style={({ pressed }) => [resolved as ViewStyle, pressed && !disabled ? pressedWash : null]}
    >
      {children}
    </Pressable>
  );
};
