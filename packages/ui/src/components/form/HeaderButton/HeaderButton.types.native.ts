import type { GestureResponderEvent } from 'react-native';

import type { HeaderButtonBaseProps } from './HeaderButton.base';

export type HeaderButtonVariant = 'contained' | 'outlined' | 'text';

export type HeaderButtonColor = 'inherit' | 'primary' | 'secondary' | 'success' | 'error' | 'info' | 'warning';

export interface HeaderButtonProps extends HeaderButtonBaseProps {
  /** @default 'contained' */
  variant?: HeaderButtonVariant;
  /** `inherit` draws in the theme's neutral inks. @default 'primary' */
  color?: HeaderButtonColor;
  /**
   * React Native has no word for it, so a device says nothing; a browser
   * (react-native-web) reads it. `aria-expanded` is read by both.
   */
  'aria-haspopup'?: HeaderButtonBaseProps['aria-haspopup'];
  onClick?: (event: GestureResponderEvent) => void;
}
