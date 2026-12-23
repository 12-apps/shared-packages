import type { StyleProp, ViewStyle } from 'react-native';

import type { MenubarBaseProps, MenubarGroupBaseProps, MenubarSeparatorBaseProps } from './Menubar.base';

export type { MenubarItem } from './Menubar.base';

export interface MenubarProps extends MenubarBaseProps {
  style?: StyleProp<ViewStyle>;
  testID?: string;
  dataTestId?: string;
}

export interface MenubarGroupProps extends MenubarGroupBaseProps {
  style?: StyleProp<ViewStyle>;
  testID?: string;
  dataTestId?: string;
  'data-testid'?: string;
}

export interface MenubarSeparatorProps extends MenubarSeparatorBaseProps {
  style?: StyleProp<ViewStyle>;
}
