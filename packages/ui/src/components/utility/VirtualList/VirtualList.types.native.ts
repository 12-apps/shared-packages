import type { StyleProp, ViewStyle } from 'react-native';

import type { VirtualGridBaseProps, VirtualListBaseProps } from './VirtualList.base';

export type { VirtualListItem, VirtualListVariant } from './VirtualList.base';

/**
 * The native `VirtualList`: the shared contract, with `style` on the outer
 * list. The web's `className`, `scrollContainerRef` and `disableInternalScroll`
 * are left out: React Native has no class names, and the list is always its own
 * scroll container (`NATIVE-NOTES.md`). The `style` handed to `renderItem`
 * carries only the row's size: `FlatList` places the rows itself.
 */
export interface VirtualListProps extends VirtualListBaseProps<ViewStyle> {
  style?: StyleProp<ViewStyle>;
  testID?: string;
  dataTestId?: string;
}

/** The native `VirtualGrid`, with the same exclusions as {@link VirtualListProps}. */
export interface VirtualGridProps extends VirtualGridBaseProps<ViewStyle> {
  style?: StyleProp<ViewStyle>;
  testID?: string;
  dataTestId?: string;
}
