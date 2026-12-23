import type { GestureResponderEvent } from 'react-native';

import type { HeaderButtonBaseProps } from './HeaderButton.base';

export type HeaderButtonVariant = 'contained' | 'outlined' | 'text';

export type HeaderButtonColor = 'inherit' | 'primary' | 'secondary' | 'success' | 'error' | 'info' | 'warning';

export interface HeaderButtonProps extends HeaderButtonBaseProps {
  /** @default 'contained' */
  variant?: HeaderButtonVariant;
  /** `inherit` draws in the theme's neutral inks. @default 'primary' */
  color?: HeaderButtonColor;
  onClick?: (event: GestureResponderEvent) => void;
}
