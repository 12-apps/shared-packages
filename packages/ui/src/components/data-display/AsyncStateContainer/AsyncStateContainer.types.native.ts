import type { StyleProp, ViewProps, ViewStyle } from 'react-native';

import type { AsyncStateContainerBaseProps } from './AsyncStateContainer.base';

export type { AsyncStateContainerBaseProps } from './AsyncStateContainer.base';

/** The native `AsyncStateContainer`: the shared contract, plus a `View`'s own props. */
export type AsyncStateContainerProps = AsyncStateContainerBaseProps &
  Omit<ViewProps, keyof AsyncStateContainerBaseProps | 'style'> & {
    style?: StyleProp<ViewStyle>;
  };
