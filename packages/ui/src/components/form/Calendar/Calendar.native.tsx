import * as React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { resolveCalendarProps } from './Calendar.helpers';
import { dayContextOf, useCalendar, useFollowDayFocus, useForwardedRoot } from './Calendar.hooks';
import { keepDayKeys } from './Calendar.keyboard';
import type { PickerFocusTarget } from './Calendar.picker';
import { useCalendarPicker } from './Calendar.picker';
import type { ResolvedCalendarProps } from './Calendar.types';
import type { CalendarProps, DayCellContext, DayStops } from './Calendar.types.native';
import { CalendarMonth } from './CalendarMonth.native';
import type { ToggleRefs } from './CalendarSelectorsCaption.native';
import { CalendarSelectorsMonth } from './CalendarSelectorsMonth.native';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import type { KeepsTouch } from '../../../platform/control-press';
import { focusOn } from '../../../platform/focus.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId } from '../../../platform/test-id';
import type { WebKeyEvent } from '../../../platform/web-keys';
import { webKeyDown } from '../../../platform/web-keys';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { resolveLabels } from '../../../utils/resolve-labels';
import { inText } from '../../typography/Text/in-text.native';
import { useEscapeKey } from '../../utility/TopLayer/TopLayer.native';

/** Where the calendar moves focus: the grid's one tab stop, a caption button, or the container. */
const useFocusPlaces = (rootRef: { current: View | null }) => {
  const stops = React.useRef<DayStops>({ own: null, outside: null });
  const toggles: ToggleRefs = React.useRef({ months: null, years: null });
  const onDay = React.useRef(false);

  const focusStop = React.useCallback(() => focusOn(stops.current.own ?? stops.current.outside), []);
  const moveFocus = React.useCallback(
    (target: PickerFocusTarget) => {
      const stop = stops.current.own ?? stops.current.outside;
      // A custom `renderDay` has no day to land on: the container takes focus.
      focusOn((target === 'day' ? stop : toggles.current[target]) ?? rootRef.current);
    },
    [rootRef],
  );
  const onDayFocus = React.useCallback((focused: boolean) => {
    onDay.current = focused;
  }, []);

  return { stops, toggles, onDay, focusStop, moveFocus, onDayFocus };
};

/** The calendar's state, with the focus its picker and its day keys move. */
const useNativeCalendar = (props: ResolvedCalendarProps, ref: React.ForwardedRef<View>) => {
  const calendar = useCalendar<View>(props);
  const { rootRef, setRoot } = useForwardedRoot(ref);
  const places = useFocusPlaces(rootRef);
  const bounds = { minDate: props.minDate, maxDate: props.maxDate };
  const picker = useCalendarPicker({ moveFocus: places.moveFocus, bounds, ...calendar });
  const picking = picker.view !== 'days';
  useEscapeKey(picker.dismiss, { active: picking });

  const noteKeyTarget = useFollowDayFocus({
    focusedDate: calendar.focusedDate,
    firstDayOfWeek: props.firstDayOfWeek,
    focusStop: places.focusStop,
  });
  // The day keys belong to the days: with a grid open there is no day on screen to move.
  const handleKeyDown = (event: WebKeyEvent) => {
    noteKeyTarget(event, places.onDay.current);
    calendar.handleKeyDown(event);
  };
  const dayContext: DayCellContext = {
    ...dayContextOf(props, calendar),
    stops: places.stops,
    reachable: !picking,
    onDayFocus: places.onDayFocus,
  };
  return {
    calendar,
    setRoot,
    toggles: places.toggles,
    bounds,
    picker,
    dayContext,
    onKeyDown: picking ? undefined : handleKeyDown,
  };
};

interface MonthsProps {
  props: ResolvedCalendarProps;
  state: ReturnType<typeof useNativeCalendar>;
}

/** The month under its selectors, or every month side by side, wrapping. */
function Months({ props, state }: MonthsProps): React.JSX.Element {
  const { calendar, toggles, bounds, picker, dayContext } = state;
  const labels = resolveLabels(EN_US_UI_LABELS.calendar, props.labels);
  const shared = { weekdayNames: calendar.weekdayNames, dayContext };
  const [firstMonth] = calendar.monthMatrices;

  if (props.captionLayout === 'selectors' && firstMonth) {
    return (
      <CalendarSelectorsMonth
        {...shared}
        matrix={firstMonth}
        bounds={bounds}
        labels={labels}
        picker={picker}
        toggles={toggles}
        onPreviousMonth={() => {
          picker.showDays();
          calendar.goToPreviousMonth();
        }}
        onNextMonth={() => {
          picker.showDays();
          calendar.goToNextMonth();
        }}
      />
    );
  }
  return (
    <>
      {calendar.monthMatrices.map((matrix, index) => (
        <CalendarMonth
          {...shared}
          // By place, not by month: an arrow keeps its focus through the change it makes.
          key={index}
          matrix={matrix}
          monthIndex={index}
          monthsToShow={props.monthsToShow}
          renderHeader={props.renderHeader}
          // Only a host that passed `labels` gets named arrows, as on the web.
          labels={props.labels ? labels : undefined}
          navigationDisabled={props.navigationDisabled === true}
          onPreviousMonth={calendar.goToPreviousMonth}
          onNextMonth={calendar.goToNextMonth}
        />
      ))}
    </>
  );
}

/** What gives a box a width of its own, or moves it sideways. */
const OWN_PLACE = ['width', 'maxWidth', 'aspectRatio', 'left', 'right', 'start', 'end', 'inset', 'insetInline', 'insetInlineStart', 'insetInlineEnd'] as const;
const SIDE_MARGINS = ['margin', 'marginHorizontal', 'marginLeft', 'marginRight', 'marginStart', 'marginEnd', 'marginInline', 'marginInlineStart', 'marginInlineEnd'] as const;

/** Whether a host's style says where the calendar stands across a column: stretched, it would leave that place for the column's start, or lose its width. */
function hasOwnPlace(style: StyleProp<ViewStyle>): boolean {
  const own: ViewStyle = StyleSheet.flatten(style) ?? {};
  return own.position === 'absolute' || OWN_PLACE.some((key) => own[key] != null && own[key] !== 'auto') || SIDE_MARGINS.some((key) => own[key] === 'auto');
}

/**
 * The native `Calendar`: the web's month grids, on React Native primitives. The
 * same dates, selection and pick grids, from the same modules. There is no
 * pointer to preview a range with, and Android's Back closes an open month or
 * year grid. See `NATIVE-NOTES.md`.
 */
export const Calendar = React.forwardRef<View, CalendarProps>(({ style, ...componentProps }, ref) => {
  const theme = useUiTheme();
  const props = resolveCalendarProps(componentProps);
  const { renderFooter } = props;
  const state = useNativeCalendar(props, ref);
  const { setRoot, onKeyDown } = state;
  const { gridRef } = state.calendar;

  return (
    <View
      ref={(node) => {
        setRoot(node);
        gridRef.current = node;
      }}
      role="application"
      aria-label={props.ariaLabel}
      tabIndex={0}
      testID={resolveTestId(componentProps, 'calendar-container')}
      style={[
        {
          padding: theme.spacing(3),
          gap: theme.spacing(3),
          borderRadius: theme.radius.md,
          backgroundColor: theme.palette.background.paper,
          boxShadow: ELEVATION_SHADOWS[1],
        },
        // A host that hugs it would give a phone's month its own 280, and not the room there is.
        props.fullWidth && !hasOwnPlace(style) ? styles.fullWidth : null,
        style,
      ]}
      {...webKeyDown(onKeyDown)}
    >
      <View style={[styles.months, { gap: theme.spacing(3) }]}>
        <Months props={props} state={state} />
      </View>

      {renderFooter ? (
        <View
          style={[
            styles.footer,
            { marginTop: theme.spacing(2), paddingTop: theme.spacing(2), borderColor: theme.palette.divider },
          ]}
          {...webKeyDown(keepDayKeys)}
        >
          {inText(renderFooter)}
        </View>
      ) : null}
    </View>
  );
});

(Calendar as KeepsTouch).keepsItsTouch = true;
Calendar.displayName = 'Calendar';
(Calendar as InlineLevel).inlineLevel = false;

export default Calendar;

const styles = StyleSheet.create({
  months: { flexDirection: 'row', flexWrap: 'wrap' },
  footer: { borderTopWidth: 1 },
  fullWidth: { alignSelf: 'stretch' },
});
