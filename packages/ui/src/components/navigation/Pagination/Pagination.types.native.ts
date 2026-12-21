import type { GestureResponderEvent, StyleProp, ViewStyle } from 'react-native';

import type { PaginationBaseProps } from './Pagination.base';

export type { PaginationBaseProps, PaginationColor, PaginationVariant } from './Pagination.base';

/**
 * The native `Pagination`: the shared contract. `onChange` keeps the web's name
 * and shape, `(event, page)`, with the press as its event; `style` reaches the
 * root, where the web takes a `className`.
 */
export interface PaginationProps extends PaginationBaseProps<GestureResponderEvent> {
  style?: StyleProp<ViewStyle>;
  testID?: string;
  /** The web spelling of the root's test id, which the shared stories pass straight through. */
  'data-testid'?: string;
}
