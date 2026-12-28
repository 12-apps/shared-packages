import type { StyleProp, ViewProps, ViewStyle } from 'react-native';

import type { AspectRatioBaseProps } from './AspectRatio.base';

export type { AspectRatioBaseProps, AspectRatioVariant } from './AspectRatio.base';

/** The native `AspectRatio`: the shared contract plus the outer `View`'s own props. */
export interface AspectRatioProps
  extends Omit<ViewProps, keyof AspectRatioBaseProps | 'style'>,
    AspectRatioBaseProps {
  style?: StyleProp<ViewStyle>;
  'data-testid'?: string;
}
