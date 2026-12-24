import { alpha } from '../../../tokens/color';
import { tintOf } from '../../../tokens/declared-role';
import { resolveContrast } from '../../../tokens/contrast.core';
import { absoluteAway, nearestToward, pageGrounds, paintedOver, worstRatio } from '../../../tokens/hold-contrast';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';
import { solidRole, type SolidTheme, themeEnds } from '../../../tokens/palette-role';

import { isSameDay } from './Calendar.dates';
import type { DateRange, DayRenderArgs, SelectionMode } from './Calendar.types';

/**
 * WHERE A DAY SITS ON THE RANGE BAND (FUT-4162).
 *
 * A selected range is ONE band behind its days, not a tile per day: the grid
 * has no column gap and each day paints its share of the band. A day strictly
 * inside the range paints all of it (`full`); the first and last day paint the
 * half that faces the rest of the range (`after` / `before`), so the band runs
 * into the round endpoint and stops at its centre. A range of one day, or no
 * range, paints none.
 *
 * While only the start is chosen, the hovered day stands in for the end, the
 * same preview `isDateInRange` draws.
 */
export type DayBand = 'none' | 'full' | 'after' | 'before';

// The other end of the range: its end, or while only the start is chosen, the
// hovered day standing in for it.
const otherEnd = (range: DateRange, hoveredDate: Date | null, isDisabled: (date: Date) => boolean) =>
  range.end ?? (hoveredDate && !isDisabled(hoveredDate) ? hoveredDate : null);

// The half an endpoint paints: towards the rest of the range.
const endpointBand = (date: Date, start: Date, other: Date): DayBand => {
  const [first, last] = start < other ? [start, other] : [other, start];
  if (isSameDay(date, first)) return 'after';
  if (isSameDay(date, last)) return 'before';
  return 'none';
};

export const bandFor = ({
  args,
  selectionMode,
  range,
  hoveredDate,
  isDisabled,
}: {
  args: DayRenderArgs;
  selectionMode: SelectionMode;
  range: DateRange;
  hoveredDate: Date | null;
  isDisabled: (date: Date) => boolean;
}): DayBand => {
  if (selectionMode !== 'range') return 'none';
  if (args.inRange) return 'full';

  // A chosen end before the start is a pair being fixed, not a range: its
  // inside is not filled, so neither end reaches towards the other.
  if (range.start && range.end && range.end < range.start) return 'none';
  const other = otherEnd(range, hoveredDate, isDisabled);
  if (!range.start || !other || isSameDay(range.start, other)) return 'none';
  return endpointBand(args.date, range.start, other);
};

/** The two colours the band and its ends are drawn from; the MUI theme and the native one both have them. */
export type BandTheme = SolidTheme & {
  palette: { primary: Parameters<typeof solidRole>[1] };
};

/**
 * The band: the brand at a quarter strength, so it reads as the brand's tint on
 * any ground (on white it is the brand three quarters of the way to white).
 */
export const BAND_OPACITY = 0.25;

export const bandColor = (theme: BandTheme): string => alpha(tintOf(theme.palette.primary), BAND_OPACITY);

/**
 * An endpoint's fill, its ink, and its fill under the pointer or a finger: the brand as a solid.
 *
 * It lies half on the band, which a solid does not know: a hover that comes nearer to the band or to a ground of the
 * calendar than the fill at rest, and under the theme's `nonText` there, goes as far the other way, away from the ink
 * (FUT-8028). `grounds` is what the calendar can lie on.
 */
export const endpointPaint = (theme: BandTheme, grounds: readonly string[] = pageGrounds(theme)) => {
  const solid = solidRole(theme, theme.palette.primary);
  const { nonText } = resolveContrast(theme.contrast);
  const around = [...grounds, ...paintedOver([bandColor(theme)], grounds)];
  const sinks = (fill: string): boolean =>
    around.some((ground) => worstRatio(fill, [ground], nonText) < Math.min(nonText, worstRatio(solid.main, [ground], nonText)));
  if (!sinks(solid.hover)) return solid;
  const apart = worstRatio(solid.hover, [solid.main], Infinity);
  const away = absoluteAway(solid.contrastText, { ...ABSOLUTE_INK, ...themeEnds(theme) });
  const hover = nearestToward(solid.main, away, (next) => worstRatio(next, [solid.main], Infinity) >= apart);
  return sinks(hover) ? { ...solid, hover: solid.main } : { ...solid, hover };
};
