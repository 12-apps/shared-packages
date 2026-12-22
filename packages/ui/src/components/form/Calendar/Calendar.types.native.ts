import type { StyleProp, ViewStyle } from 'react-native';

import type { CalendarProps as WebCalendarProps, DayCellContext as WebDayCellContext } from './Calendar.types';
import type { FocusTarget } from '../../../platform/focus-on.native';
import type { TestIdProps } from '../../../platform/test-id';

export type {
  CalendarCaptionLayout,
  CalendarInternalState,
  CalendarTodayIndicator,
  DateRange,
  DayRenderArgs,
  HeaderRenderContext,
  MonthMatrix,
  MonthMatrixDay,
  SelectionMode,
} from './Calendar.types';

/** The native `Calendar`: the web's contract without its two CSS hooks, with a `style` on the container. */
export interface CalendarProps extends Omit<WebCalendarProps, 'className' | 'dayClassName'>, TestIdProps {
  /** On the container, over its own look: a host that already has a surface drops the padding and the shadow here. */
  style?: StyleProp<ViewStyle>;
}

/** The two places the grid's tab stop can be: the day of its own month, or an outside copy of it. */
export interface DayStops {
  own: FocusTarget | null;
  outside: FocusTarget | null;
}

/** What every cell shares, on native: no class and no hover, and where to report the tab stop and its focus. */
export interface DayCellContext extends Omit<WebDayCellContext, 'dayClassName' | 'onHover' | 'onHoverEnd'> {
  stops: { current: DayStops };
  /** `false` while a pick grid stands over the days: nothing under it is a tab stop. */
  reachable: boolean;
  onDayFocus: (focused: boolean) => void;
}
