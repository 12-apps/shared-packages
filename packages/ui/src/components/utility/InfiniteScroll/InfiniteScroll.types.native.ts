import type { StyleProp, ViewStyle } from 'react-native';

import type { InfiniteScrollBaseProps } from './InfiniteScroll.base';

export type {
  InfiniteScrollBaseProps,
  InfiniteScrollState,
  InfiniteScrollVariant,
} from './InfiniteScroll.base';

/**
 * The native `InfiniteScroll`: the shared contract, plus the scroll view's
 * `style` and `testID`. `className` and `scrollableTarget` are left out: native
 * owns its scroll view (see `NATIVE-NOTES.md`).
 */
export interface InfiniteScrollProps extends InfiniteScrollBaseProps {
  style?: StyleProp<ViewStyle>;
  testID?: string;
}
