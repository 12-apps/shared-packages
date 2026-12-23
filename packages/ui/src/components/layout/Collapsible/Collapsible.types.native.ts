import type { StyleProp, ViewProps, ViewStyle } from 'react-native';

import type { CollapsibleBaseProps, CollapsibleContentBaseProps } from './Collapsible.base';

export type CollapsibleProps = CollapsibleBaseProps &
  Omit<ViewProps, keyof CollapsibleBaseProps | 'style' | 'role'> & {
    style?: StyleProp<ViewStyle>;
  };

export type CollapsibleContentProps = CollapsibleContentBaseProps &
  Omit<ViewProps, keyof CollapsibleContentBaseProps | 'style'> & {
    style?: StyleProp<ViewStyle>;
  };
