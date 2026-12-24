import * as React from 'react';
import { StyleSheet, View } from 'react-native';

import { getMonthLabel } from './Calendar.dates';
import { MONTH_COLUMNS, YEAR_COLUMNS } from './Calendar.metrics';
import type { CalendarPicker } from './Calendar.picker';
import type { DateBounds } from './Calendar.views';
import { MONTH_INDEXES, canShiftMonth, monthOptions, yearPickerOptions } from './Calendar.views';
import type { MonthDaysProps } from './CalendarMonth.native';
import { MonthDays, MonthFrame } from './CalendarMonth.native';
import { CalendarPickerGrid } from './CalendarPickerGrid.native';
import type { ToggleRefs } from './CalendarSelectorsCaption.native';
import { CalendarSelectorsCaption } from './CalendarSelectorsCaption.native';
import type { CalendarLabels } from '../../../copy/labels';
import { useSpentEscape } from '../../../platform/spent-escape.native';

export interface CalendarSelectorsMonthProps extends MonthDaysProps {
  bounds: DateBounds;
  labels: CalendarLabels;
  picker: CalendarPicker;
  toggles: ToggleRefs;
  onPreviousMonth: () => void;
  onNextMonth: () => void;
}

/**
 * The one month of `captionLayout="selectors"`: the month/year caption over the
 * days, or over the month or year grid that stands in for them. The days keep
 * their place, unseen and out of reach, while a grid is open, so opening one
 * never resizes the calendar.
 */
export function CalendarSelectorsMonth({
  matrix,
  weekdayNames,
  dayContext,
  bounds,
  labels,
  picker,
  toggles,
  onPreviousMonth,
  onNextMonth,
}: CalendarSelectorsMonthProps): React.JSX.Element {
  const { locale } = dayContext;
  const idPrefix = React.useId();
  const monthsId = `${idPrefix}-months`;
  const yearsId = `${idPrefix}-years`;
  const shown = new Date(matrix.year, matrix.month, 1);
  const picking = picker.view !== 'days';
  // Over the caption too: a dismissed grid is gone, and the focus on its button, when the key comes up.
  const escapeKeys = useSpentEscape(picking);

  return (
    <MonthFrame index={0} fill={dayContext.fullWidth} isAlone keys={escapeKeys}>
      <CalendarSelectorsCaption
        monthText={getMonthLabel(matrix.month, locale, 'long')}
        monthNames={MONTH_INDEXES.map((index) => getMonthLabel(index, locale, 'long'))}
        year={matrix.year}
        view={picker.view}
        labels={labels}
        monthsId={monthsId}
        yearsId={yearsId}
        canGoPrevious={canShiftMonth(shown, -1, bounds)}
        canGoNext={canShiftMonth(shown, 1, bounds)}
        toggles={toggles}
        onToggle={picker.toggle}
        onEscape={picker.dismiss}
        onPreviousMonth={onPreviousMonth}
        onNextMonth={onNextMonth}
      />

      <View>
        <View
          testID="calendar-days"
          aria-hidden={picking}
          accessibilityElementsHidden={picking}
          importantForAccessibility={picking ? 'no-hide-descendants' : 'auto'}
          style={picking ? styles.covered : null}
        >
          <MonthDays matrix={matrix} weekdayNames={weekdayNames} dayContext={dayContext} />
        </View>
        {picker.view === 'months' ? (
          <CalendarPickerGrid
            id={monthsId}
            ariaLabel={labels.months}
            columns={MONTH_COLUMNS}
            options={monthOptions(matrix, locale, bounds)}
            testId="calendar-months"
            onPick={picker.pickMonth}
            onDismiss={picker.dismiss}
          />
        ) : null}
        {picker.view === 'years' ? (
          <CalendarPickerGrid
            id={yearsId}
            ariaLabel={labels.years}
            columns={YEAR_COLUMNS}
            options={yearPickerOptions(matrix, bounds)}
            testId="calendar-years"
            scrollable
            onPick={picker.pickYear}
            onDismiss={picker.dismiss}
          />
        ) : null}
      </View>
    </MonthFrame>
  );
}

const styles = StyleSheet.create({
  covered: { opacity: 0, pointerEvents: 'none' },
});
