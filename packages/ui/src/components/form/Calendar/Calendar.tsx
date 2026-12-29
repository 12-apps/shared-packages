import type { SxProps, Theme } from '@mui/material/styles/index.js';
import Box from '@mui/material/Box/index.js';
import Paper from '@mui/material/Paper/index.js';
import React, { useCallback } from 'react';

import { asPage } from '../../../platform/as-page';
import { EN_US_CALENDAR_LABELS } from '../../../copy/en-US.calendar';
import { rem, sxRem } from '../../../tokens/relative';
import { resolveLabels } from '../../../utils/resolve-labels';

import { resolveCalendarProps } from './Calendar.helpers';
import { dayContextOf, useCalendar, useFollowDayFocus, useForwardedRoot } from './Calendar.hooks';
import type { PickerFocusTarget } from './Calendar.picker';
import { useCalendarPicker } from './Calendar.picker';
import type { CalendarProps, DayCellContext, ResolvedCalendarProps } from './Calendar.types';
import { CalendarMonth } from './CalendarMonth';
import { CalendarSelectorsMonth } from './CalendarSelectorsMonth';

const KEYBOARD_RING = {
  outline: (theme: Theme) => `${rem(theme, 2)} solid`,
  outlineColor: 'primary.main',
  outlineOffset: sxRem(2),
} as const;

const containerSx = (monthsToShow: number, fullWidth: boolean): SxProps<Theme> => ({
  p: 3,
  ...(fullWidth ? { width: '100%', boxSizing: 'border-box' } : {}),
  display: 'flex',
  flexDirection: monthsToShow > 1 ? 'row' : 'column',
  gap: 3,
  outline: 'none',
  // The ring is for a KEYBOARD reader's place, so it shows on keyboard focus
  // only — on the container, or on a day inside it — and never after a tap.
  // Two rules, not one list: a browser without `:has` drops a whole selector
  // list it cannot parse, and would lose the container's own ring with it.
  '&:focus-visible': KEYBOARD_RING,
  '&:has(:focus-visible)': KEYBOARD_RING,
});

// The months' row. Filling, it takes the container's whole width even where
// the container lays it out in a row (two months or more).
const monthsSx = (fullWidth: boolean): SxProps<Theme> => ({
  display: 'flex',
  gap: 3,
  flexWrap: 'wrap',
  ...(fullWidth ? { flex: '1 1 auto', minWidth: 0 } : {}),
});

/** Where each target of the picker's focus is: the grid's one tab stop, or the button a dismissed grid came from. */
const FOCUS_SELECTOR: Record<PickerFocusTarget, string> = {
  day: '[role="gridcell"][tabindex="0"]',
  months: '[data-testid="calendar-month-select"]',
  years: '[data-testid="calendar-year-select"]',
};

const usePickerFocus = (rootRef: React.RefObject<HTMLDivElement | null>) =>
  useCallback(
    (target: PickerFocusTarget) => {
      const root = rootRef.current;
      // A custom `renderDay` has no gridcell button: the container takes focus,
      // and the arrow keys still move the day from there.
      (root?.querySelector<HTMLElement>(FOCUS_SELECTOR[target]) ?? root)?.focus();
    },
    [rootRef],
  );

/** The tab stop as a day of its OWN month — side by side, an outside copy of it comes first in the DOM. */
const OWN_MONTH_STOP = '[role="gridcell"][tabindex="0"][data-in-month="true"]';
const ANY_STOP = '[role="gridcell"][tabindex="0"]';

const useDayStopFocus = (rootRef: React.RefObject<HTMLDivElement | null>) =>
  useCallback(() => {
    const root = rootRef.current;
    (root?.querySelector<HTMLElement>(OWN_MONTH_STOP) ?? root?.querySelector<HTMLElement>(ANY_STOP))?.focus();
  }, [rootRef]);

const isOnDay = (event: React.KeyboardEvent): boolean =>
  (event.target as HTMLElement).getAttribute('role') === 'gridcell';

/** The calendar's state, with the focus its picker and its day keys move. */
const useWebCalendar = (props: ResolvedCalendarProps, ref: React.ForwardedRef<HTMLDivElement>) => {
  const calendar = useCalendar<HTMLDivElement>(props);
  const { rootRef, setRoot } = useForwardedRoot(ref);
  const moveFocus = usePickerFocus(rootRef);
  const bounds = { minDate: props.minDate, maxDate: props.maxDate };
  const picker = useCalendarPicker({ moveFocus, bounds, ...calendar });
  const noteKeyTarget = useFollowDayFocus({
    focusedDate: calendar.focusedDate,
    firstDayOfWeek: props.firstDayOfWeek,
    focusStop: useDayStopFocus(rootRef),
  });
  const dayContext: DayCellContext = {
    ...dayContextOf(props, calendar),
    dayClassName: props.dayClassName,
    onHover: calendar.handleDateMouseEnter,
    onHoverEnd: calendar.handleDateMouseLeave,
  };
  return { calendar, setRoot, bounds, picker, noteKeyTarget, dayContext };
};

export const Calendar = asPage(React.forwardRef<HTMLDivElement, CalendarProps>((componentProps, ref) => {
  const props = resolveCalendarProps(componentProps);
  const { monthsToShow, locale, renderHeader, renderFooter, className, ariaLabel } = props;

  const { calendar, setRoot, bounds, picker, noteKeyTarget, dayContext } = useWebCalendar(props, ref);
  const labels = resolveLabels(EN_US_CALENDAR_LABELS, props.labels);
  // The selectors caption always resolves to one month (see the helpers).
  const firstMonth = calendar.monthMatrices[0];

  return (
    <Paper
      ref={setRoot}
      className={className}
      role="application"
      aria-label={ariaLabel}
      tabIndex={0}
      // The day keys belong to the days: with a month or year grid open there
      // is no focused day on screen to move.
      onKeyDown={
        picker.view === 'days'
          ? (event) => {
              noteKeyTarget(event, isOnDay(event));
              calendar.handleKeyDown(event);
            }
          : undefined
      }
      data-testid="calendar-container"
      sx={containerSx(monthsToShow, props.fullWidth)}
    >
      <Box ref={calendar.gridRef} sx={monthsSx(props.fullWidth)}>
        {props.captionLayout === 'selectors' && firstMonth ? (
          <CalendarSelectorsMonth
            matrix={firstMonth}
            locale={locale}
            weekdayNames={calendar.weekdayNames}
            dayContext={dayContext}
            bounds={bounds}
            labels={labels}
            picker={picker}
            onPreviousMonth={() => {
              picker.showDays();
              calendar.goToPreviousMonth();
            }}
            onNextMonth={() => {
              picker.showDays();
              calendar.goToNextMonth();
            }}
          />
        ) : (
          calendar.monthMatrices.map((matrix, index) => (
            <CalendarMonth
              key={`month-${matrix.year}-${matrix.month}`}
              matrix={matrix}
              monthIndex={index}
              monthsToShow={monthsToShow}
              locale={locale}
              weekdayNames={calendar.weekdayNames}
              renderHeader={renderHeader}
              // Only a host that passed `labels` gets named arrows; without them the caption is as it was.
              labels={props.labels ? labels : undefined}
              onPreviousMonth={calendar.goToPreviousMonth}
              onNextMonth={calendar.goToNextMonth}
              navigationDisabled={props.navigationDisabled === true}
              dayContext={dayContext}
            />
          ))
        )}
      </Box>

      {renderFooter && (
        <Box sx={{ mt: 2, pt: 2, borderTop: 1, borderColor: 'divider' }}>{renderFooter}</Box>
      )}
    </Paper>
  );
}));

Calendar.displayName = 'Calendar';

export default Calendar;
