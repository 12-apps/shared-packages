import { labelsWidth, lineWidth, type ChoiceLayout } from './ChoiceRow.metrics';

/**
 * How far from the real width a layout event may be. react-native-web reports
 * whole px, rounded to the nearest one. A device reports the fractions it drew,
 * snapped to its screen's px, so it is closer.
 */
export const REPORT_ERROR_PX = 0.5;

/**
 * Where a row of `columns` options goes, from the row's reported width and the
 * one-line width each option reported; `null` until all are known. Columns only
 * when they fit whatever was lost in rounding: each option is taken as wide as
 * it can be and the row as narrow. So a label is never cut, and a row with less
 * than 1px to spare for each option and 1px more (half of that where the
 * reports are exact) may stack. None of these widths depends on the answer, so
 * the answer cannot swing. `ownWidths`: each option takes its own width on the
 * line, not the widest one's (`mainFirst`).
 */
export function decide(room: number | null, widths: readonly (number | null)[], gap: number, columns = 2, ownWidths = false): ChoiceLayout {
  const known = widths.filter((width): width is number => width !== null);
  if (!room || known.length < widths.length) return null;
  if (known.length === 0) return 'columns';
  const widest = known.map((width) => width + REPORT_ERROR_PX);
  const line = ownWidths ? labelsWidth(widest, gap) : lineWidth(Math.max(...widest), gap, columns);
  return line <= room - REPORT_ERROR_PX ? 'columns' : 'stacked';
}
