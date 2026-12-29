import type { DayRenderArgs } from './Calendar.types';

/** Whether the day's face is filled: the chosen day, or either end of a range. */
export const isEndpoint = (day: DayRenderArgs): boolean =>
  day.selected || day.rangeStart || day.rangeEnd;

/** Whether the whole cell is drawn faded: a day outside the month that cannot be picked. One that can keeps its ink whole. */
export const isFaded = (day: DayRenderArgs): boolean => day.disabled && !day.inCurrentMonth;

/** The palette path of a day's ink. The web hands it to `sx`; native looks it up. */
export type DayInk =
  | 'primary.contrastText'
  | 'text.primary'
  | 'text.secondary'
  | 'text.disabled'
  | 'transparent';

export const colorFor = (day: DayRenderArgs, visible: boolean, locked: boolean): DayInk => {
  if (isEndpoint(day)) return 'primary.contrastText';
  // On a calendar shown LOCKED (`navigationDisabled`, a disabled picker) every
  // day is disabled, and the ones inside the range are the value the grid
  // states: on the band the disabled ink was 1.56:1, so they take the secondary
  // ink (FUT-4482, review round 9). A live range CAN span a blocked day (a
  // host's `isDateDisabled`: Sundays, holidays); that day keeps the disabled
  // ink, so it still reads as the one that cannot be picked.
  if (day.disabled) return locked && day.inRange ? 'text.secondary' : 'text.disabled';
  // Outside days that are switched off still occupy the grid, they just have
  // nothing to show.
  if (!visible) return 'transparent';
  // A day of the month beside this one can be picked, so it reads as text: the secondary ink, never a faded one (FUT-8042).
  return day.inCurrentMonth ? 'text.primary' : 'text.secondary';
};

/**
 * The caption as a title: its first letter upper-cased in the calendar's own
 * language ("novembro de 2026" → "Novembro de 2026"), as a heading reads in
 * pt-BR; `Intl` writes month names lower-case there. The caption only — the
 * grid's name and a day's name keep `Intl`'s words, which a sentence quotes.
 */
export const captionOf = (monthName: string, locale: string): string => {
  const [first = '', ...rest] = [...monthName];
  return `${first.toLocaleUpperCase(locale)}${rest.join('')}`;
};

/**
 * A day's spoken name, whole: "1 de outubro de 2026". The cell's text is the
 * bare number, which a screen reader would read as "1" — in a two-month range
 * calendar that is two different days.
 */
export const dayName = (date: Date, locale: string): string =>
  date.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
