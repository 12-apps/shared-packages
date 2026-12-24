import type { StyleProp, ViewProps, ViewStyle } from 'react-native';

import type { CollapsibleBaseProps, CollapsibleContentBaseProps } from './Collapsible.base';
import type { TestIdProps } from '../../../platform/test-id';

export type CollapsibleProps = CollapsibleBaseProps &
  TestIdProps &
  Omit<ViewProps, keyof CollapsibleBaseProps | keyof TestIdProps | 'style' | 'role'> & {
    style?: StyleProp<ViewStyle>;
  };

export type CollapsibleContentProps = CollapsibleContentBaseProps &
  Omit<ViewProps, keyof CollapsibleContentBaseProps | 'style'> & {
    style?: StyleProp<ViewStyle>;
  };
