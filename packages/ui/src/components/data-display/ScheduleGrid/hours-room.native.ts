import { SCHEDULE_GRID_METRICS as M } from './ScheduleGrid.metrics';
import { trackCount, type ScheduleGridLayout } from './schedule-grid-layout';

/** The widest hours, "20:39–00:00", in design px: 74.5 in Inter, 67 in Arial, and a little for a device's own font. */
const HOURS = 78;
/** A cell's and a block's own borders, both sides. */
const BORDERS = 4;

/**
 * The layout with its blocks' side paddings given up, evenly and only as far as
 * the cell's own, where the days are too narrow for whole hours. The web keeps
 * them for the drag grips; here a grip's bar moves to the block's very edge.
 */
export function withRoomForHours(layout: ScheduleGridLayout, width: number, dayCount: number, hasTotal: boolean): ScheduleGridLayout {
  if (layout.scrolls) return layout;
  const gaps = (trackCount(dayCount, hasTotal) - 1) * M.gap;
  const day = (width - layout.name - (hasTotal ? layout.total : 0) - gaps) / dayCount;
  const sides = layout.blockStart + layout.blockEnd;
  const share = Math.min(1, (day - 2 * M.cellPadding - BORDERS - HOURS) / sides);
  const side = (padding: number): number => Math.max(M.cellPadding, padding * share);
  return { ...layout, blockStart: side(layout.blockStart), blockEnd: side(layout.blockEnd) };
}
