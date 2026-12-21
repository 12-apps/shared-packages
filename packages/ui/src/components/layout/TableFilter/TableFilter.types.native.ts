import type { StyleProp, ViewStyle } from 'react-native';

import type {
  TableFilterLayoutProps as WebLayoutProps,
  TableFilterMainProps as WebMainProps,
} from './TableFilter.types';

export type {
  TableFilterCheckboxFieldProps,
  TableFilterCheckboxOption,
  TableFilterKeywordProps,
  TableFilterPanelProps,
  TableFilterProps,
  TableFilterRange,
  TableFilterRangeFieldProps,
  TableFilterSectionProps,
} from './TableFilter.types';

/** The web's props with `style` in the place of `className`. */
export interface TableFilterLayoutProps extends Omit<WebLayoutProps, 'className'> {
  style?: StyleProp<ViewStyle>;
}

/** The web's props with `style` in the place of `className`. */
export interface TableFilterMainProps extends Omit<WebMainProps, 'className'> {
  style?: StyleProp<ViewStyle>;
}
