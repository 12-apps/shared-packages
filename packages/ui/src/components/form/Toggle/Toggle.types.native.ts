import type { ToggleBaseProps } from './Toggle.base';
import type * as React from 'react';
import type { BlurEvent, FocusEvent, GestureResponderEvent, StyleProp, ViewStyle } from 'react-native';

export type { ToggleBaseProps } from './Toggle.base';

export interface ToggleProps extends ToggleBaseProps {
  /** What the toggle stands for, handed back to `onClick` and `onChange`. */
  value: NonNullable<unknown>;
  selected?: boolean;
  fullWidth?: boolean;
  disabled?: boolean;
  children?: React.ReactNode;
  'aria-label'?: string;
  'aria-describedby'?: string;
  /** Calling `preventDefault()` keeps `onChange` from being called, as on the web. */
  onClick?: (event: GestureResponderEvent, value: string | number | undefined) => void;
  onChange?: (event: GestureResponderEvent, value: string | number | undefined) => void;
  onFocus?: (event: FocusEvent) => void;
  onBlur?: (event: BlurEvent) => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  'data-testid'?: string;
}
