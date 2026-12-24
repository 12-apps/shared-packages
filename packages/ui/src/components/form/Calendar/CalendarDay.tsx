import { getOverlayAlpha, type SxProps, type Theme } from '@mui/material/styles/index.js';
import Box from '@mui/material/Box/index.js';
import type { FC } from 'react';
import React from 'react';

import { alpha } from '../../../tokens/color';
import { pageGrounds, paintedOver } from '../../../tokens/hold-contrast';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';
import { rem, sxRem } from '../../../tokens/relative';
import { surfaces } from '../../../tokens/surfaces';

import type { DayBand } from './Calendar.band';
import { bandColor, endpointPaint } from './Calendar.band';
import { colorFor, dayName, isEndpoint } from './Calendar.look';
import { DAY_SIZE, MONTH_SIZE, WEEK_COLUMNS } from './Calendar.metrics';
import type { DayRenderArgs } from './Calendar.types';

/**
 * A column's width: the 304 design px a month asked for when its seven 40px
 * cells sat 4px apart, shared by seven columns that now touch (FUT-4162). The
 * cell fills its column up to this size, so the month shrinks with its
 * container instead of holding a fixed 304px floor (FUT-3861).
 */
const COLUMN_SIZE = sxRem(MONTH_SIZE.maxWidth / WEEK_COLUMNS);

/** 304/7 wide to 40 tall: the day's face is a 40 design px circle at full size. */
const CELL_RATIO = '38 / 35';

/** Emotion's documented flag for a positional selector known safe here. */
const NTH_CHILD_IS_SAFE =
  ' /* emotion-disable-server-rendering-unsafe-selector-warning-please-do-not-use-this-the-warning-exists-for-a-reason */';

interface DayState extends DayRenderArgs {
  outside: boolean;
  focused: boolean;
}

// Order matters: these land on the element in the order listed.
const CLASS_FLAGS: Array<[keyof DayState, string]> = [
  ['selected', 'selected'],
  ['inRange', 'in-range'],
  ['rangeStart', 'range-start'],
  ['rangeEnd', 'range-end'],
  ['disabled', 'disabled'],
  ['today', 'today'],
  ['outside', 'outside'],
  ['hovered', 'hovered'],
  ['focused', 'focused'],
];

const dayClassNames = (state: DayState, custom?: string): string =>
  [
    'calendar-day',
    ...CLASS_FLAGS.filter(([flag]) => state[flag]).map(([, name]) => name),
    ...(custom ? [custom] : []),
  ].join(' ');

// The band's share of the cell (see `Calendar.band.ts`): all of it, or the
// half that faces the rest of the range.
const BAND_IMAGE: Record<Exclude<DayBand, 'none'>, (band: string) => string> = {
  full: (band) => `linear-gradient(${band}, ${band})`,
  after: (band) => `linear-gradient(to right, transparent 50%, ${band} 50%)`,
  before: (band) => `linear-gradient(to left, transparent 50%, ${band} 50%)`,
};

// A gradient's `to right` is physical; a right-to-left grid starts a range on
// its right, so the two halves trade places there.
const inDirection = (band: Exclude<DayBand, 'none'>, theme: Theme): Exclude<DayBand, 'none'> => {
  if (theme.direction !== 'rtl' || band === 'full') return band;
  return band === 'after' ? 'before' : 'after';
};

const faceBackgroundFor = (day: DayRenderArgs): ((theme: Theme) => string) | string =>
  isEndpoint(day) ? (theme) => endpointPaint(theme).main : 'transparent';

/** The papers a calendar is drawn on: its own, and the one of a popover it is flattened into. */
const PAPER_ELEVATIONS = [1, 8];

/** What a calendar lies on: the page, the paper and the raised surface, and in dark each under the white MUI lifts a paper with. */
const calendarGrounds = (theme: Theme): string[] => {
  const flat = [...pageGrounds(theme), surfaces(theme).raised];
  if (theme.palette.mode !== 'dark') return flat;
  return [...flat, ...paintedOver(PAPER_ELEVATIONS.map((lift) => alpha(ABSOLUTE_INK.white, Number(getOverlayAlpha(lift)))), flat)];
};

const hoverBackgroundFor = (day: DayRenderArgs): ((theme: Theme) => string) | string | undefined => {
  if (day.disabled) return undefined;
  return isEndpoint(day) ? (theme) => endpointPaint(theme, calendarGrounds(theme)).hover : 'action.hover';
};

// The band reaches the cell's edges so neighbouring days join; where a week
// row ends, it rounds off instead of stopping square: half the cell each way
// is a half-round cap on a cell as tall as it is wide.
const BAND_RADIUS = '50%';

const capRadius = (side: 'start' | 'end', fill: boolean) => {
  const radius = fill ? FILL_CAP_RADIUS : BAND_RADIUS;
  return side === 'start'
    ? { borderStartStartRadius: radius, borderEndStartRadius: radius }
    : { borderStartEndRadius: radius, borderEndEndRadius: radius };
};

/**
 * One cell: the band, painted on the button across its whole column, and the
 * day's round face, a `::before` circle behind the number. The face is a
 * pseudo-element so the button's own content stays the bare day number a host's
 * tests query (`getByText('27')` is the cell, as it always was).
 */
/**
 * Today's ring, opt-in (`todayIndicator="ring"`): a hairline-and-a-half inset
 * on the face, in the primary colour. An endpoint is already filled with that
 * colour, so it carries none.
 */
const todayRingFor = (day: DayRenderArgs, ring: boolean): ((theme: Theme) => string) | undefined =>
  ring && day.today && !isEndpoint(day)
    ? // A disabled today keeps its ring in the disabled ink, like its number:
      // a primary ring on a dead grid reads as the one live day (round 6).
      (theme: Theme) =>
        `inset 0 0 0 ${rem(theme, DAY_SIZE.todayRing)} ${day.disabled ? theme.palette.text.disabled : theme.palette.primary.main}`
    : undefined;

/**
 * A filling calendar's cell (`fullWidth`): the whole column wide, so a range's
 * band runs unbroken however far the columns spread, and exactly as tall as the
 * 40 design px face — the face is as tall as the cell, so it keeps its size
 * while only the spacing grows. A row's end caps round at half that height
 * (the radius clamps on a smaller cell) rather than half a wide cell's width.
 */
const FILL_CELL_HEIGHT = sxRem(DAY_SIZE.cell);
const FILL_CAP_RADIUS = sxRem(DAY_SIZE.cell / 2);

// A filling cell is 40 tall at every width, never a ratio of its column: a
// tap target under 600 wide is 40 design px each way, and a ratio made a 36px
// column 33 tall at 320 (FUT-4156, round 3). The frame gives the columns their
// 40 (`DateRangePicker.frame`).
const cellSize = (fill: boolean) =>
  fill
    ? { width: '100%', maxWidth: '100%', height: FILL_CELL_HEIGHT, justifySelf: 'stretch' }
    : { width: COLUMN_SIZE, maxWidth: '100%', aspectRatio: CELL_RATIO, justifySelf: 'stretch' };

const dayCellSx = (
  day: DayRenderArgs,
  band: DayBand,
  visible: boolean,
  ring: boolean,
  fill: boolean,
  locked: boolean,
): SxProps<Theme> => ({
  position: 'relative',
  isolation: 'isolate',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  // The column it ASKS for keeps the month's intrinsic width at 304 (FUT-3861),
  // now that the seven columns carry no gap between them; `maxWidth` and the
  // column's `minmax(0, 1fr)` let it give way below that, and the ratio keeps
  // it 40 tall at full size and shrinking with it.
  ...cellSize(fill),
  boxSizing: 'border-box',
  padding: 0,
  border: 'none',
  background: 'none',
  backgroundImage: band === 'none' ? 'none' : (theme: Theme) => BAND_IMAGE[inDirection(band, theme)](bandColor(theme)),
  cursor: day.disabled ? 'not-allowed' : 'pointer',
  color: isEndpoint(day) ? (theme) => endpointPaint(theme).contrastText : colorFor(day, visible, locked),
  opacity: !day.inCurrentMonth && visible ? DAY_SIZE.outsideOpacity : 1,
  fontWeight: day.today || isEndpoint(day) ? 'bold' : 'normal',
  // `nth-child`, counting every cell of the week: a hidden outside day is an
  // inert `span` placeholder (FUT-4144), and `nth-of-type` counted only the
  // buttons, so the caps landed mid-week in a month with hidden outside days.
  //
  // Emotion warns on `:nth-child` in development, because a server render can
  // put its style tag between the cells and shift the count. The calendar is
  // never server-rendered into that position, and every screen that showed one
  // printed the warning as a console error (FUT-4156), so the selectors carry
  // Emotion's own opt-out flag.
  [`&:nth-child(7n + 1)${NTH_CHILD_IS_SAFE}`]: capRadius('start', fill),
  [`&:nth-child(7n)${NTH_CHILD_IS_SAFE}`]: capRadius('end', fill),
  '&::before': {
    content: '""',
    position: 'absolute',
    inset: 0,
    margin: 'auto',
    zIndex: -1,
    // A circle as tall as the cell: 40 design px at full size (FUT-3861).
    height: '100%',
    aspectRatio: '1 / 1',
    maxWidth: '100%',
    borderRadius: '50%',
    backgroundColor: faceBackgroundFor(day),
    boxShadow: todayRingFor(day, ring),
  },
  '&:hover::before': {
    backgroundColor: hoverBackgroundFor(day),
  },
  '&:focus': { outline: 'none' },
  // Keyboard focus only: a tapped day is already marked by what the tap did.
  '&:focus-visible::before': {
    outline: (theme: Theme) => `${rem(theme, 2)} solid`,
    outlineColor: 'primary.main',
    outlineOffset: sxRem(1),
  },
});

export interface CalendarDayProps {
  day: DayRenderArgs;
  /** BCP-47 tag the day's accessible name is written in. Default: en-US. */
  locale?: string;
  band: DayBand;
  focused: boolean;
  showOutsideDays: boolean;
  /** Ring today's face (`todayIndicator="ring"`). */
  todayRing?: boolean;
  /** Fill the column (`CalendarProps.fullWidth`). */
  fullWidth?: boolean;
  /** The whole calendar is shown locked (`CalendarProps.navigationDisabled`). */
  locked?: boolean;
  dayClassName?: (args: DayRenderArgs) => string;
  onSelect: (date: Date) => void;
  onHover: (date: Date) => void;
  onHoverEnd: () => void;
}

export const CalendarDay: FC<CalendarDayProps> = ({
  day,
  locale = 'en-US',
  band,
  focused,
  showOutsideDays,
  todayRing = false,
  fullWidth,
  locked,
  dayClassName,
  onSelect,
  onHover,
  onHoverEnd,
}) => {
  const visible = day.inCurrentMonth || showOutsideDays;
  const state: DayState = { ...day, outside: !day.inCurrentMonth, focused };

  // A day hidden by `showOutsideDays={false}` keeps its place in the grid and
  // nothing else: no button to click in a blank, no name, no tab stop that
  // cannot be seen (FUT-4144).
  if (!visible) {
    return (
      <Box
        component="span"
        aria-hidden="true"
        data-testid="calendar-outside-placeholder"
        sx={cellSize(fullWidth === true)}
      />
    );
  }

  return (
    <Box
      component="button"
      // A day picks; it never submits the form a calendar sits in (FUT-4156).
      type="button"
      role="gridcell"
      tabIndex={focused ? 0 : -1}
      aria-selected={day.selected}
      aria-disabled={day.disabled}
      aria-current={day.today ? 'date' : undefined}
      aria-label={dayName(day.date, locale)}
      data-in-month={day.inCurrentMonth}
      className={dayClassNames(state, dayClassName?.(day))}
      data-testid={`calendar-date-${day.date.getDate()}`}
      onClick={() => onSelect(day.date)}
      onMouseEnter={() => onHover(day.date)}
      onMouseLeave={onHoverEnd}
      sx={dayCellSx(day, band, visible, todayRing, fullWidth === true, locked === true)}
    >
      {day.selected && (
        <Box component="span" data-testid="calendar-selected-date" sx={{ display: 'none' }} />
      )}
      {day.today && (
        <Box component="span" data-testid="calendar-today" sx={{ display: 'none' }} />
      )}
      {day.date.getDate()}
    </Box>
  );
};
