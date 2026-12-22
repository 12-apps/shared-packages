/**
 * THE PICKER'S NUMBERS, WITHOUT A RENDERER: the widths its in-page layout is
 * decided with, and the quick list's own sizes. Every value is a design px; the
 * web passes them through its theme's density (`remPx`), the native build draws
 * them as they are.
 */

/**
 * Framed months: the grid's intrinsic 304 a month and 24 between two
 * (`MONTH_SX`), plus the frame's 16px padding a side and its hairline. The
 * column beside: the `gap: 4` to the frame and the 220 a `dd/mm/aaaa` field
 * and its label read well in.
 */
const FRAMED_MONTHS: Readonly<Record<number, number>> = { 1: 338, 2: 666 };
const BESIDE_COLUMN = 252;

/** The narrowest a day column gets before the frame gives up its side padding. */
export const FILL_COLUMN_MIN = 40;

/** What seven such columns and the frame's two hairlines need. */
export const FILL_ROW_MIN = 7 * FILL_COLUMN_MIN + 2;

/** The fields' column beside a filling frame, at most. */
export const FILL_FIELDS_WIDTH = 320;

export type FieldsPlacement = 'beside' | 'below';

export interface PickerLayout {
  months: number;
  placement: FieldsPlacement;
}

/** The design px a frame around `months` month grids needs (see FRAMED_MONTHS). */
export function framedMonthsWidth(months: number): number {
  return FRAMED_MONTHS[months] ?? (FRAMED_MONTHS[2]! * months) / 2;
}

/**
 * The layout for a picker `width` px wide asking for `requested` months, in
 * order of preference: every month requested with the fields beside, then
 * under them, then one month beside, then one under. `px` renders a design px
 * in the host's density.
 */
export function chooseLayout(
  width: number,
  requested: number,
  px: (design: number) => number = (design) => design,
): PickerLayout {
  const beside = px(BESIDE_COLUMN);
  const counts = requested > 1 ? [requested, 1] : [requested];
  for (const months of counts) {
    const framed = px(framedMonthsWidth(months));
    if (width >= framed + beside) return { months, placement: 'beside' };
    if (width >= framed) return { months, placement: 'below' };
  }
  return { months: 1, placement: 'below' };
}

/** The quick list: a column beside the months, a row of pills over them. */
export const QUICK = {
  /** The column's own width, at least and at most. */
  column: { min: 168, max: 200 },
  /** Between two entries, and inside one, in spacing units. */
  gap: 0.5,
  padding: { x: 1.5, y: 0.75 },
  text: { size: 14, lineHeight: 1.4 },
  /** Why an entry is refused, under its label. */
  reason: { size: 11, lineHeight: 1.3, gap: 0.25 },
  /** Room for the focus ring in the row that scrolls, in spacing units. */
  rowInset: 0.25,
  ring: { width: 2, offset: 1 },
} as const;
