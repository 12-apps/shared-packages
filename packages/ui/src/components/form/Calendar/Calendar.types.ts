import type { CalendarLabels } from '../../../copy/labels';

export type SelectionMode = 'single' | 'range';

export interface DateRange {
  start?: Date | null;
  end?: Date | null;
}

export interface DayRenderArgs {
  date: Date;
  inCurrentMonth: boolean;
  selected: boolean;
  inRange: boolean;
  rangeStart: boolean;
  rangeEnd: boolean;
  disabled: boolean;
  today: boolean;
  hovered?: boolean;
}

/**
 * What the caption above the days holds. `'arrows'` (the default) is the month
 * title between previous/next arrows. `'selectors'` replaces the title with a
 * month button and a year button that swap the day grid for a month grid or a
 * year grid — for dates far from today, such as a birth date.
 */
export type CalendarCaptionLayout = 'arrows' | 'selectors';

/** How today's day is marked — see `CalendarProps.todayIndicator`. */
export type CalendarTodayIndicator = 'bold' | 'ring';

export interface HeaderRenderContext {
  month: number;
  year: number;
}

export interface CalendarProps {
  /**
   * The grid's accessible name. REQUIRED: the container is a
   * `role="application"`, so a screen reader announces this and nothing else —
   * and the package cannot know whether it picks a delivery day or a birthday.
   */
  ariaLabel: string;

  // Mode
  selectionMode?: SelectionMode; // default: 'single'

  // Controlled values
  value?: Date | null; // single mode
  range?: DateRange; // range mode
  onChange?: (value: Date | null) => void; // single
  onRangeChange?: (range: Required<DateRange>) => void; // fired when both ends chosen
  onIntermediateRangeChange?: (partial: DateRange) => void; // while hovering/choosing

  // Display
  numberOfMonths?: number; // default: 1 in single, 2 in range
  firstDayOfWeek?: 0 | 1 | 2 | 3 | 4 | 5 | 6; // default: locale
  locale?: string; // e.g. 'en-US'
  showOutsideDays?: boolean; // days from prev/next month
  /**
   * How today is marked. `'bold'` (the default) is the bold number it always
   * was; `'ring'` adds a hairline ring in the primary colour around the day's
   * face, for a calendar a reader must place a period against today on.
   */
  todayIndicator?: CalendarTodayIndicator;
  showWeekNumbers?: boolean;
  /**
   * Fill the width the calendar is given instead of stopping at a month's
   * intrinsic 304 design px. The seven columns spread across it and the day
   * faces keep their size (40 design px at most): only the spacing grows, and a
   * range's band still runs unbroken across the columns. For a calendar laid
   * into a page section whose edges it must meet. Default: false.
   */
  fullWidth?: boolean;
  /**
   * The month arrows are disabled (`'arrows'` caption): for a calendar shown
   * for a period that cannot change right now, whose days are all disabled
   * too — a live arrow beside a dead grid reads as the one control left.
   * Default: false.
   */
  navigationDisabled?: boolean;
  /** default: 'arrows'. `'selectors'` always shows one month. */
  captionLayout?: CalendarCaptionLayout;
  /**
   * The month the calendar opens on when nothing is chosen yet (no `value`, no
   * `range.start`). Default: today's month. Read once, on mount.
   */
  defaultMonth?: Date;
  /**
   * The selectors caption's accessible names (`captionLayout="selectors"`);
   * the English pack answers for any key left out. A pt-BR host passes
   * `UI_LABELS['pt-BR'].calendar`.
   */
  labels?: Partial<CalendarLabels>;

  // Constraints
  minDate?: Date;
  maxDate?: Date;
  isDateDisabled?: (date: Date) => boolean; // business logic disable
  minRangeLength?: number; // nights, default 1
  maxRangeLength?: number;

  // Behavior
  allowSameDayRange?: boolean; // default: true
  closeOnSelect?: boolean; // for popover host; default: single=true, range=when both set
  fixedRange?: boolean; // pick start then auto-calc end by minRangeLength
  autoFocus?: boolean;

  // Rendering hooks
  renderDay?: (args: DayRenderArgs) => React.ReactNode;
  renderHeader?: (ctx: HeaderRenderContext) => React.ReactNode;
  renderFooter?: React.ReactNode;

  // Styling hooks
  className?: string;
  dayClassName?: (args: DayRenderArgs) => string;
}

type CalendarDefaultedKeys =
  | 'selectionMode'
  | 'value'
  | 'range'
  | 'firstDayOfWeek'
  | 'locale'
  | 'showOutsideDays'
  | 'minRangeLength'
  | 'allowSameDayRange'
  | 'autoFocus'
  | 'captionLayout'
  | 'todayIndicator'
  | 'fullWidth';

// CalendarProps with the defaults already applied, plus the month count resolved
// from numberOfMonths and the selection mode.
export type ResolvedCalendarProps = CalendarProps &
  Required<Pick<CalendarProps, CalendarDefaultedKeys>> & { monthsToShow: number };

export interface MonthMatrixDay {
  date: Date;
  inCurrentMonth: boolean;
  key: string;
}

export interface MonthMatrix {
  weeks: MonthMatrixDay[][];
  month: number;
  year: number;
}

export interface CalendarInternalState {
  focusedDate: Date;
  hoveredDate: Date | null;
}

/** Everything a cell needs that is the same for every cell in the calendar. */
export interface DayCellContext {
  selectionMode: SelectionMode;
  /** BCP-47 tag each day's spoken name is written in. */
  locale: string;
  value: Date | null;
  range: DateRange;
  hoveredDate: Date | null;
  focusedDate: Date;
  today: Date;
  showOutsideDays: boolean;
  /** How today is marked (`CalendarProps.todayIndicator`). */
  todayIndicator: CalendarTodayIndicator;
  /** Spread the columns across the width (`CalendarProps.fullWidth`). */
  fullWidth: boolean;
  /**
   * The whole calendar is shown locked (`CalendarProps.navigationDisabled`,
   * which a disabled `DateRangePicker` sets): its in-range days keep the
   * secondary ink. A live calendar's blocked days keep the disabled ink.
   */
  locked: boolean;
  isDisabled: (date: Date) => boolean;
  renderDay?: CalendarProps['renderDay'];
  dayClassName?: CalendarProps['dayClassName'];
  onSelect: (date: Date) => void;
  onHover: (date: Date) => void;
  onHoverEnd: () => void;
}
