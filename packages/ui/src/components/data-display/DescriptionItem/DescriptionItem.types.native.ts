import type { StyleProp, ViewStyle } from 'react-native';

import type { DescriptionItemBaseProps } from './DescriptionItem.base';

export type {
  DescriptionItemAlign,
  DescriptionItemBaseProps,
  DescriptionItemOrientation,
} from './DescriptionItem.base';

/** The native `DescriptionItem`: the shared contract, a `style` and React Native's own test id. */
export interface DescriptionItemProps extends DescriptionItemBaseProps {
  testID?: string;
  dataTestId?: string;
  style?: StyleProp<ViewStyle>;
}
