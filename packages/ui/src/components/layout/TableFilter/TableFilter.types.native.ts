import type { StyleProp, ViewStyle } from 'react-native';

import type {
  TableFilterLayoutProps as WebLayoutProps,
  TableFilterMainProps as WebMainProps,
  TableFilterRangeFieldProps as WebRangeFieldProps,
} from './TableFilter.types';

export type {
  TableFilterCheckboxFieldProps,
  TableFilterCheckboxOption,
  TableFilterKeywordProps,
  TableFilterPanelProps,
  TableFilterProps,
  TableFilterRange,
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

/** The web's props without `step`: a native field has no stepper. */
export type TableFilterRangeFieldProps = Omit<WebRangeFieldProps, 'step'>;
