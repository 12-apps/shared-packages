import * as React from 'react';
import { Pressable, StyleSheet, Text as RNText, View, type ViewStyle } from 'react-native';

import type { DayBand } from './Calendar.band';
import { bandColor, bandFor, endpointFill, endpointHoverFill } from './Calendar.band';
import { isSameDay } from './Calendar.dates';
import { colorFor, dayName, isEndpoint, type DayInk } from './Calendar.look';
import { DAY_SIZE, TOUCH_TARGET, WEEK_COLUMNS } from './Calendar.metrics';
import { buildDayArgs } from './Calendar.selection';
import type { DayCellContext, DayRenderArgs, MonthMatrixDay } from './Calendar.types.native';
import { webAria, webRole } from '../../../platform/aria';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';
import { inText } from '../../typography/Text/in-text.native';

const inkOf = (theme: UiTheme, ink: DayInk): string => {
  const { palette } = theme;
  const inks: Record<DayInk, string> = {
    'primary.contrastText': palette.primary.contrastText,
    'text.primary': palette.text.primary,
    'text.secondary': palette.text.secondary,
    'text.disabled': palette.text.disabled,
    transparent: 'transparent',
  };
  return inks[ink];
};

/** The band's share of the cell: all of it, or the half that faces the rest of the range. */
const BAND_EDGES: Record<Exclude<DayBand, 'none'>, ViewStyle> = {
  full: { start: 0, end: 0 },
  after: { start: '50%', end: 0 },
  before: { start: 0, end: '50%' },
};

const CAP = DAY_SIZE.cell / 2;

/** Where a week row ends, the band rounds off instead of stopping square. */
const capOf = (column: number): ViewStyle => {
  if (column === 0) return { borderTopStartRadius: CAP, borderBottomStartRadius: CAP };
  if (column === WEEK_COLUMNS - 1) return { borderTopEndRadius: CAP, borderBottomEndRadius: CAP };
  return {};
};

const faceFill = (theme: UiTheme, day: DayRenderArgs, pressed: boolean): string => {
  if (isEndpoint(day)) return pressed && !day.disabled ? endpointHoverFill(theme) : endpointFill(theme);
  return pressed && !day.disabled ? theme.palette.action.hover : 'transparent';
};

/** Today's ring, opt-in. A filled face carries none; a disabled today keeps its ring in the disabled ink. */
const ringOf = (theme: UiTheme, day: DayRenderArgs, ring: boolean): ViewStyle =>
  ring && day.today && !isEndpoint(day)
    ? {
        borderWidth: DAY_SIZE.todayRing,
        borderColor: day.disabled ? theme.palette.text.disabled : theme.palette.primary.main,
      }
    : {};

interface DayLookProps {
  day: DayRenderArgs;
  band: DayBand;
  column: number;
  todayRing: boolean;
  locked: boolean;
  pressed: boolean;
}

/**
 * The band and the round face over it. The face is a circle as wide as the
 * column up to its full size, and the band is as tall as the face. The size is
 * settled by one view and the ratio by the one inside it, because Yoga applies
 * `aspectRatio` before `maxWidth` on a single view.
 */
function DayLook({ day, band, column, todayRing, locked, pressed }: DayLookProps): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View style={styles.look}>
      {band === 'none' ? null : (
        <View
          testID={`calendar-band-${band}`}
          style={[styles.band, BAND_EDGES[band], capOf(column), { backgroundColor: bandColor(theme) }]}
        />
      )}
      <View style={styles.faceSize}>
        <View style={[styles.face, { backgroundColor: faceFill(theme, day, pressed) }, ringOf(theme, day, todayRing)]}>
          <RNText
            maxFontSizeMultiplier={MAX_NUMBER_SCALE}
            style={{
              ...muiTypeStyle(theme, 'body2'),
              letterSpacing: 0,
              fontWeight: day.today || isEndpoint(day) ? '700' : '400',
              color: inkOf(theme, colorFor(day, true, locked)),
            }}
          >
            {day.date.getDate()}
          </RNText>
        </View>
      </View>
    </View>
  );
}

/** The largest system text size two digits still fit the round face at. */
const MAX_NUMBER_SCALE = 1.8;

interface CalendarDayProps {
  day: DayRenderArgs;
  column: number;
  context: DayCellContext;
}

/** The built-in day: a whole column wide and a touch target tall, however small its face is. */
function CalendarDay({ day, column, context }: CalendarDayProps): React.JSX.Element {
  const { stops } = context;
  // A day hidden by `showOutsideDays={false}` keeps its place in the grid and nothing else.
  if (!day.inCurrentMonth && !context.showOutsideDays) {
    return <View aria-hidden testID="calendar-outside-placeholder" style={styles.cell} />;
  }

  const isStop = isSameDay(day.date, context.focusedDate);
  const place = day.inCurrentMonth ? 'own' : 'outside';
  return (
    <Pressable
      ref={isStop ? (node) => { stops.current[place] = node; } : undefined}
      {...webRole('gridcell')}
      {...webAria({ 'aria-current': day.today ? 'date' : undefined })}
      tabIndex={isStop && context.reachable ? 0 : -1}
      aria-selected={day.selected}
      disabled={day.disabled}
      aria-label={dayName(day.date, context.locale)}
      testID={`calendar-date-${day.date.getDate()}`}
      onPress={() => context.onSelect(day.date)}
      onFocus={() => context.onDayFocus(true)}
      onBlur={() => context.onDayFocus(false)}
      style={[styles.cell, day.inCurrentMonth ? null : styles.outside]}
    >
      {({ pressed }) => (
        <>
          {day.selected ? <View testID="calendar-selected-date" style={styles.marker} /> : null}
          {day.today ? <View testID="calendar-today" style={styles.marker} /> : null}
          <DayLook
            day={day}
            band={bandFor({ ...context, args: day })}
            column={column}
            todayRing={context.todayIndicator === 'ring'}
            locked={context.locked}
            pressed={pressed}
          />
        </>
      )}
    </Pressable>
  );
}

export interface CalendarDayCellProps {
  day: MonthMatrixDay;
  /** Its place in the week, from the first day: the band rounds off at either end. */
  column: number;
  context: DayCellContext;
}

/** One cell of the grid: the built-in day, or the host's `renderDay` centred in the same column. */
export function CalendarDayCell({ day, column, context }: CalendarDayCellProps): React.JSX.Element {
  const args = buildDayArgs({ ...context, day });
  if (context.renderDay) return <View style={styles.hostCell}>{inText(context.renderDay(args))}</View>;
  return <CalendarDay day={args} column={column} context={context} />;
}

const COLUMN: ViewStyle = { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, justifyContent: 'center' };

const styles = StyleSheet.create({
  cell: { ...COLUMN, minHeight: TOUCH_TARGET },
  // No width of its own: a host's day would else make a month in a host that hugs it wider than its seven columns.
  hostCell: { ...COLUMN, width: 0, alignItems: 'center', paddingVertical: DAY_SIZE.rowGap / 2 },
  outside: { opacity: DAY_SIZE.outsideOpacity },
  marker: { display: 'none' },
  look: { alignItems: 'center', justifyContent: 'center' },
  band: { position: 'absolute', top: 0, bottom: 0 },
  faceSize: { width: '100%', maxWidth: DAY_SIZE.cell },
  face: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: DAY_SIZE.cell / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
