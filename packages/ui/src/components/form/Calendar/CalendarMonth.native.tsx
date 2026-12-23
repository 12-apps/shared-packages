import * as React from 'react';
import { Pressable, StyleSheet, Text as RNText, View, type TextStyle, type ViewStyle } from 'react-native';

import { getMonthName } from './Calendar.dates';
import { keepDayKeys } from './Calendar.keyboard';
import { captionOf } from './Calendar.look';
import { MONTH_SIZE, TOUCH_TARGET, WEEKDAY_FONT_SIZE, WEEKDAY_ROW_HEIGHT, WEEK_COLUMNS } from './Calendar.metrics';
import type { CalendarProps, DayCellContext, MonthMatrix } from './Calendar.types.native';
import { CalendarDayCell } from './CalendarDay.native';
import type { CalendarLabels } from '../../../copy/labels';
import { Icon } from '../../../icons/Icon.native';
import { webAria } from '../../../platform/aria';
import { webKeyDown } from '../../../platform/web-keys';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';

/** The two arrows' accessible names; an icon alone names nothing. */
type MonthArrowLabels = Pick<CalendarLabels, 'previousMonth' | 'nextMonth'>;

const ARROWS = {
  previous: { icon: 'ChevronLeft', label: 'previousMonth', testId: 'calendar-prev-month' },
  next: { icon: 'ChevronRight', label: 'nextMonth', testId: 'calendar-next-month' },
} as const;

export interface MonthArrowProps {
  to: keyof typeof ARROWS;
  labels?: MonthArrowLabels;
  disabled: boolean;
  onPress: () => void;
}

/** A month arrow, a touch target each way. */
export function MonthArrow({ to, labels, disabled, onPress }: MonthArrowProps): React.JSX.Element {
  const { palette } = useUiTheme();
  const arrow = ARROWS[to];
  return (
    <Pressable
      role="button"
      aria-label={labels?.[arrow.label]}
      testID={arrow.testId}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.arrow, pressed ? { backgroundColor: palette.action.hover } : null]}
    >
      <Icon name={arrow.icon} color={disabled ? palette.action.disabled : palette.action.active} />
    </Pressable>
  );
}

/** The month's name as a heading. A host's own header sits in its place, bare text included. */
function MonthTitle({ title }: { title: React.ReactNode }): React.JSX.Element {
  const theme = useUiTheme();
  const text: TextStyle = {
    ...muiTypeStyle(theme, 'h6'),
    fontWeight: '700',
    textAlign: 'center',
    color: theme.palette.text.primary,
  };
  if (typeof title === 'string') {
    return (
      <RNText role="heading" {...webAria({ 'aria-level': 2 })} style={[styles.title, text]}>
        {title}
      </RNText>
    );
  }
  return (
    <View
      role="heading"
      {...webAria({ 'aria-level': 2 })}
      {...webKeyDown(keepDayKeys)}
      style={[styles.title, styles.hostTitle]}
    >
      {renderTextChildren(title, text)}
    </View>
  );
}

function WeekdayRow({ weekdayNames }: { weekdayNames: string[] }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View role="row" style={[styles.week, { marginBottom: theme.spacing(1) - 2 }]}>
      {weekdayNames.map((weekday, index) => (
        // Narrow weekday names repeat within a week ('S', 'T'), so position is the only stable key here.
        <View key={`weekday-${index}`} role="columnheader" testID={`calendar-weekday-${index}`} style={styles.weekday}>
          <RNText
            style={{
              fontFamily: theme.typography.fontFamily,
              fontSize: WEEKDAY_FONT_SIZE,
              fontWeight: '700',
              color: theme.palette.text.secondary,
            }}
          >
            {weekday}
          </RNText>
        </View>
      ))}
    </View>
  );
}

export interface MonthDaysProps {
  matrix: MonthMatrix;
  weekdayNames: string[];
  dayContext: DayCellContext;
}

/** The weekday row and the day grid under a month's caption. */
export function MonthDays({ matrix, weekdayNames, dayContext }: MonthDaysProps): React.JSX.Element {
  return (
    <>
      <WeekdayRow weekdayNames={weekdayNames} />
      <View
        role="grid"
        aria-label={getMonthName(matrix.month, matrix.year, dayContext.locale)}
        testID="calendar-grid"
      >
        {matrix.weeks.map((week) => (
          <View key={week[0]?.key} role="row" style={styles.week}>
            {week.map((day, column) => (
              <CalendarDayCell key={day.key} day={day} column={column} context={dayContext} />
            ))}
          </View>
        ))}
      </View>
    </>
  );
}

/**
 * A month's box: its share of the row, stopping at a month's own width unless
 * it fills. Where nothing else gives a width (a centred host), a strip with no
 * height asks for it: its seven pieces wrap, so it never holds the month wider
 * than the room there is. A fixed width would.
 */
export function MonthFrame({
  index,
  fill,
  keys,
  children,
}: {
  index: number;
  fill: boolean;
  /** Key handlers for everything inside, as `webKeyDown` and its siblings give them. */
  keys?: object;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <View testID={`calendar-month-${index}`} style={[styles.month, fill ? null : styles.monthCeiling]} {...keys}>
      {fill ? null : (
        <View aria-hidden style={styles.sizer}>
          {Array.from({ length: WEEK_COLUMNS }, (_, column) => (
            <View key={column} style={styles.sizerColumn} />
          ))}
        </View>
      )}
      {children}
    </View>
  );
}

export interface CalendarMonthProps extends MonthDaysProps {
  monthIndex: number;
  monthsToShow: number;
  renderHeader?: CalendarProps['renderHeader'];
  /** The arrows' accessible names. */
  labels?: MonthArrowLabels;
  navigationDisabled: boolean;
  onPreviousMonth: () => void;
  onNextMonth: () => void;
}

/** One month: its caption between the arrows, and its days. Only the outermost months carry arrows. */
export function CalendarMonth({
  matrix,
  monthIndex,
  monthsToShow,
  weekdayNames,
  renderHeader,
  labels,
  navigationDisabled,
  onPreviousMonth,
  onNextMonth,
  dayContext,
}: CalendarMonthProps): React.JSX.Element {
  const theme = useUiTheme();
  const { month, year } = matrix;
  const { locale } = dayContext;
  const isFirst = monthIndex === 0;
  const isLast = monthIndex === monthsToShow - 1;

  return (
    <MonthFrame index={monthIndex} fill={dayContext.fullWidth}>
      <View testID="calendar-header" style={[styles.header, { marginBottom: theme.spacing(1) }]}>
        {isFirst ? (
          <MonthArrow to="previous" labels={labels} disabled={navigationDisabled} onPress={onPreviousMonth} />
        ) : null}
        <MonthTitle
          title={renderHeader ? renderHeader({ month, year }) : captionOf(getMonthName(month, year, locale), locale)}
        />
        {isLast ? (
          <MonthArrow to="next" labels={labels} disabled={navigationDisabled} onPress={onNextMonth} />
        ) : null}
      </View>
      <MonthDays matrix={matrix} weekdayNames={weekdayNames} dayContext={dayContext} />
    </MonthFrame>
  );
}

/** Seven columns, each a touch target wide: 4 over the web's month. */
const MONTH_WIDTH = WEEK_COLUMNS * TOUCH_TARGET;

const COLUMN: ViewStyle = { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 };

const styles = StyleSheet.create({
  month: { flexGrow: 1, flexShrink: 1, flexBasis: MONTH_SIZE.basis, minWidth: 0 },
  monthCeiling: { maxWidth: MONTH_WIDTH },
  sizer: { flexDirection: 'row', flexWrap: 'wrap', height: 0 },
  sizerColumn: { width: TOUCH_TARGET },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: TOUCH_TARGET },
  // In a browser never narrower than its longest word, as the web's: any narrower and it breaks inside that word.
  title: { ...COLUMN, minWidth: 'auto' },
  // A host's own header gives way instead: one it cuts short to a line would push the next arrow out of the month.
  hostTitle: { minWidth: 0, alignItems: 'center' },
  arrow: {
    width: TOUCH_TARGET,
    height: TOUCH_TARGET,
    borderRadius: TOUCH_TARGET / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  week: { flexDirection: 'row' },
  weekday: { ...COLUMN, minHeight: WEEKDAY_ROW_HEIGHT, alignItems: 'center', justifyContent: 'center' },
});
