import type { TableFilterRange } from './TableFilter.types';

/** What a bound's text stands for; blank or not a number is "no bound". */
export function parseBound(text: string): number | undefined {
  if (text.trim() === '') return undefined;
  const parsed = Number(text);
  return Number.isNaN(parsed) ? undefined : parsed;
}

/**
 * {@link parseBound} for a field that hands over the raw text: a pt-BR phone
 * keyboard types `1,5`. The web's `<input type="number">` does this itself.
 */
export const parseTypedBound = (text: string): number | undefined => parseBound(text.replace(',', '.'));

/** Inverted range: both ends set and max < min (surfaced to the user as an error). */
export const isRangeInverted = (value: TableFilterRange): boolean =>
  value.min != null && value.max != null && value.max < value.min;
