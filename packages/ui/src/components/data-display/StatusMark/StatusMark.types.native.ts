import type { StyleProp, ViewStyle } from 'react-native';

import type { StatusMarkBaseProps } from './StatusMark.base';

export type { StatusMarkBaseProps, StatusMarkTone } from './StatusMark.base';

/** The native `StatusMark`: the shared contract, plus a caller style laid over the resolved one. */
export interface StatusMarkProps extends StatusMarkBaseProps {
  style?: StyleProp<ViewStyle>;
  'data-testid'?: string;
}
