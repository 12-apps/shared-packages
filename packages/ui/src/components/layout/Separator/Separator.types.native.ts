import type { StyleProp, ViewProps, ViewStyle } from 'react-native';

import type { SeparatorBaseProps } from './Separator.base';
import type { TestIdProps } from '../../../platform/test-id';

export type { SeparatorOrientation, SeparatorSize } from './Separator.base';

/** `gradient` is the web's only: see `NATIVE-NOTES.md`. */
export type SeparatorVariant = 'solid' | 'dashed' | 'dotted';

export type SeparatorProps = SeparatorBaseProps &
  TestIdProps &
  Omit<ViewProps, keyof SeparatorBaseProps | keyof TestIdProps | 'style' | 'role'> & {
    variant?: SeparatorVariant;
    style?: StyleProp<ViewStyle>;
  };
