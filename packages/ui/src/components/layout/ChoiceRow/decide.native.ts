import type { ChoiceLayout } from './ChoiceRow.metrics';

/**
 * How far from the real width a layout event may be. react-native-web reports
 * whole px, rounded to the nearest one. A device reports the fractions it drew,
 * snapped to its screen's px, so it is closer.
 */
export const REPORT_ERROR_PX = 0.5;

/**
 * Where a pair goes, from the row's reported width and the one-line width each
 * option reported; `null` until all are known. Two columns only when they fit
 * whatever was lost in rounding: each option is taken as wide as it can be and
 * the row as narrow. So a label is never cut, and a pair with less than 3px to
 * spare (1.5px where the reports are exact) may stack. None of the three widths
 * depends on the answer, so the answer cannot swing.
 */
export function decide(room: number | null, widths: readonly (number | null)[], gap: number): ChoiceLayout {
  const known = widths.filter((width): width is number => width !== null);
  if (!room || known.length < widths.length) return null;
  if (known.length === 0) return 'columns';
  const widest = Math.max(...known) + REPORT_ERROR_PX;
  return widest * 2 + gap <= room - REPORT_ERROR_PX ? 'columns' : 'stacked';
}
