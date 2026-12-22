import type { SxProps, Theme } from '@mui/material/styles/index.js';
import Box from '@mui/material/Box/index.js';
import Paper from '@mui/material/Paper/index.js';
import React, { useCallback, useEffect, useRef } from 'react';

import { EN_US_UI_LABELS } from '../../../en-US.labels';
import { rem, sxRem } from '../../../tokens/relative';
import { resolveLabels } from '../../../utils/resolve-labels';

import { resolveCalendarProps } from './Calendar.helpers';
import { useCalendar } from './Calendar.hooks';
import { navigateFocus } from './Calendar.keyboard';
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

type CalendarState = ReturnType<typeof useCalendar<HTMLDivElement>>;

const buildDayContext = (props: ResolvedCalendarProps, calendar: CalendarState): DayCellContext => ({
  selectionMode: props.selectionMode,
  locale: props.locale,
  value: props.value,
  range: props.range,
  showOutsideDays: props.showOutsideDays,
  todayIndicator: props.todayIndicator,
  fullWidth: props.fullWidth,
  locked: props.navigationDisabled === true,
  renderDay: props.renderDay,
  dayClassName: props.dayClassName,
  hoveredDate: calendar.hoveredDate,
  focusedDate: calendar.focusedDate,
  today: calendar.today,
  isDisabled: calendar.isDisabled,
  onSelect: calendar.handleDateClick,
  onHover: calendar.handleDateMouseEnter,
  onHoverEnd: calendar.handleDateMouseLeave,
});

// The container is the forwarded ref's AND the picker's: focus falls back to it.
const useRootRef = (forwarded: React.ForwardedRef<HTMLDivElement>) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const setRoot = useCallback(
    (node: HTMLDivElement | null) => {
      rootRef.current = node;
      if (typeof forwarded === 'function') forwarded(node);
      else if (forwarded) forwarded.current = node;
    },
    [forwarded],
  );
  return { rootRef, setRoot };
};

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

/**
 * Keeps the keyboard's place visible when it is on a DAY.
 *
 * The arrows move the grid's one tab stop (`focusedDate`), and that is enough
 * while the container holds focus. But a reader who tabbed onto a day, or
 * clicked one, has focus on that day's button: the tab stop moved and focus
 * stayed behind on a cell that is no longer it, so the ring sat on the old day
 * and a month change unmounted it under the reader.
 *
 * So a NAVIGATION key pressed on a day notes where the tab stop was, and once
 * it has moved, focus follows it to the day in its own month. Any other key —
 * Enter, Tab, Escape — clears the note: Enter re-sets the same day and must
 * leave focus alone, and a stale note would pull focus into the grid on the
 * next mouse pick.
 */
const useFollowDayFocus = (
  rootRef: React.RefObject<HTMLDivElement | null>,
  focusedDate: Date,
  firstDayOfWeek: number,
) => {
  const movedFrom = useRef<number | null>(null);
  useEffect(() => {
    const from = movedFrom.current;
    movedFrom.current = null;
    if (from === null || from === focusedDate.getTime()) return;
    const root = rootRef.current;
    (root?.querySelector<HTMLElement>(OWN_MONTH_STOP) ?? root?.querySelector<HTMLElement>(ANY_STOP))?.focus();
  }, [rootRef, focusedDate]);
  return (event: React.KeyboardEvent) => {
    const onDay = (event.target as HTMLElement).getAttribute('role') === 'gridcell';
    const moves = navigateFocus(event.key, focusedDate, { firstDayOfWeek, shiftKey: event.shiftKey }) !== null;
    movedFrom.current = onDay && moves ? focusedDate.getTime() : null;
  };
};

export const Calendar = React.forwardRef<HTMLDivElement, CalendarProps>((componentProps, ref) => {
  const props = resolveCalendarProps(componentProps);
  const { monthsToShow, locale, renderHeader, renderFooter, className, ariaLabel } = props;

  const calendar = useCalendar<HTMLDivElement>(props);
  const { rootRef, setRoot } = useRootRef(ref);
  const moveFocus = usePickerFocus(rootRef);
  const bounds = { minDate: props.minDate, maxDate: props.maxDate };
  const picker = useCalendarPicker({ moveFocus, bounds, ...calendar });
  const dayContext = buildDayContext(props, calendar);
  const noteKeyTarget = useFollowDayFocus(rootRef, calendar.focusedDate, props.firstDayOfWeek);
  const labels = resolveLabels(EN_US_UI_LABELS.calendar, props.labels);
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
              noteKeyTarget(event);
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
});

Calendar.displayName = 'Calendar';

export default Calendar;
