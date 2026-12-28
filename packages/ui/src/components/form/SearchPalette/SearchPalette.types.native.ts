import type { StyleProp, ViewStyle } from 'react-native';

import type { SearchPaletteBaseProps } from './SearchPalette.base';

export type { SearchFilterChip, SearchResultLead } from './SearchPalette.base';

/**
 * The native `SearchPalette`. The web's `submitKeyLabel` names a key of a
 * physical keyboard and is absent here; `className` is `style`.
 */
export interface SearchPaletteProps<T> extends SearchPaletteBaseProps<T> {
  /** Added to the card's own style. */
  style?: StyleProp<ViewStyle>;
  testID?: string;
  'data-testid'?: string;
}
