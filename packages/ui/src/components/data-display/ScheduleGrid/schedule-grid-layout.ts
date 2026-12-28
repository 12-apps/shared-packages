import { SCHEDULE_GRID_METRICS as M } from './ScheduleGrid.metrics';

/**
 * WHICH COLUMNS THE GRID GETS AT A WIDTH, as numbers both renderers read: the
 * web writes them as container queries (`frameSx`), the native grid picks one
 * from its own measured width ({@link scheduleGridLayout}). All in design px.
 */

/** The columns a row has: the name, the days, the total (when there is one). */
export function trackCount(dayCount: number, hasTotal: boolean): number {
  return 1 + dayCount + (hasTotal ? 1 : 0);
}

/**
 * The narrowest container a layout fits in, in px: its name column, its days
 * at their minimum, its total, and the gaps between them — for THIS grid's
 * day count, so a fortnight scrolls where a week still fits.
 */
function fitsFrom(dayCount: number, hasTotal: boolean, name: number, day: number, total: number): number {
  return name + dayCount * day + (hasTotal ? total : 0) + (trackCount(dayCount, hasTotal) - 1) * M.gap;
}

/** From how wide a container each unscrolled layout is drawn. */
export function layoutBounds(dayCount: number, hasTotal: boolean): { wide: number; compact: number } {
  return {
    wide: fitsFrom(dayCount, hasTotal, M.nameColumn.wide, M.dayMin.wide, M.totalColumn.wide),
    compact: fitsFrom(dayCount, hasTotal, M.nameColumn.compact, M.dayMin.compact, M.totalColumn.compact),
  };
}

/** The columns at one width: the name, the narrowest day, the total, and a block's side paddings. */
export interface ScheduleGridLayout {
  name: number;
  day: number;
  total: number;
  blockStart: number;
  blockEnd: number;
  /** The days do not fit at their minimum: they scroll sideways beside the names. */
  scrolls: boolean;
}

/** The layout of a grid `width` wide: the steps `frameSx` writes as container queries. */
export function scheduleGridLayout(width: number, dayCount: number, hasTotal: boolean): ScheduleGridLayout {
  const { wide, compact } = layoutBounds(dayCount, hasTotal);
  const total = width < wide ? M.totalColumn.compact : M.totalColumn.wide;
  const { start, end, tight } = M.blockPadding;
  let step = { name: M.nameColumn.wide as number, day: M.dayMin.wide as number, blockStart: start as number, blockEnd: end as number };
  if (width < wide) step = { name: M.nameColumn.compact, day: M.dayMin.compact, blockStart: tight, blockEnd: tight };
  if (width < compact) step = { ...step, day: M.dayMin.scrolled, blockStart: start, blockEnd: end };
  if (width < M.narrowBelow) step = { name: M.nameColumn.narrow, day: M.dayMin.narrow, blockStart: M.cellPadding, blockEnd: M.cellPadding };
  // The columns' own sum, not the bound: a short range in a phone-sized pane passes the bound and still overflows.
  return { ...step, total, scrolls: fitsFrom(dayCount, hasTotal, step.name, step.day, total) > width };
}
