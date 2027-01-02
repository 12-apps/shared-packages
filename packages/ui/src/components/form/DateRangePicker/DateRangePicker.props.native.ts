import type { StyleProp, ViewStyle } from 'react-native';

import type { DateRangePickerProps as WebDateRangePickerProps } from './DateRangePicker.types';
import type { TestIdProps } from '../../../platform/test-id';

export type {
  DateRangeChangeMeta,
  DateRangeDraft,
  DateRangePickerMessages,
  DateRangePickerState,
  DateRangeProblem,
  DateRangeStatus,
  DayString,
  DayWindow,
  QuickRange,
  QuickRangeContext,
  ResolvedQuickRange,
  WeekStart,
} from './DateRangePicker.types';

/** The native `DateRangePicker`: the web's contract without its CSS hook, with a `style` on the root. */
export interface DateRangePickerProps extends Omit<WebDateRangePickerProps, 'className' | 'dataTestId'>, TestIdProps {
  /** On the root, over its own look: a host that already has a surface drops the padding and the shadow here. */
  style?: StyleProp<ViewStyle>;
}
