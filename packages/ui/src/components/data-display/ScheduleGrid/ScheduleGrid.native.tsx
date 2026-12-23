import * as React from 'react';
import { useWindowDimensions, View } from 'react-native';

import { withRoomForHours } from './hours-room.native';
import { EN_US_SCHEDULE_GRID_LABELS } from './ScheduleGrid.en-US';
import { SCHEDULE_GRID_METRICS as M } from './ScheduleGrid.metrics';
import { GridPanes, type GridLines } from './ScheduleGrid.panes.native';
import { MessageRow, type GridDraw } from './ScheduleGrid.parts.native';
import type { GridLook } from './ScheduleGrid.styles.native';
import type { ScheduleGridProps } from './ScheduleGrid.types.native';
import { scheduleGridLayout, trackCount } from './schedule-grid-layout';
import { useGridWidth } from './useGridWidth.native';
import { useRowHeights } from './useRowHeights.native';
import { useScrollToDay } from './useScrollToDay.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { resolveLabels } from '../../../utils/resolve-labels';
import { VisuallyHidden } from '../../utility/VisuallyHidden/VisuallyHidden.native';

/** How the grid is drawn `width` wide: its columns, and the px of its boxes on this device. */
function useGridLook(width: number, dayCount: number, hasTotal: boolean): GridLook {
  const theme = useUiTheme();
  const { fontScale } = useWindowDimensions();
  const factor = fontScale * theme.density.factor;
  const across = width / factor;
  const layout = withRoomForHours(scheduleGridLayout(across, dayCount, hasTotal), across, dayCount, hasTotal);
  return { theme, scale: (px) => px * factor, layout };
}

/** The error wins over the skeleton, and both over the rows, as on the web. */
function linesOf(props: ScheduleGridProps, rowCount: number): GridLines {
  if (props.error) return 'none';
  if (props.loading) return 'loading';
  return rowCount > 0 ? 'rows' : 'none';
}

/** How wide the days and the total are together, before the device's text size. */
function tracksWidth({ day, total }: GridLook['layout'], dayCount: number, hasTotal: boolean): number {
  return dayCount * day + (hasTotal ? total : 0) + (trackCount(dayCount, hasTotal) - 2) * M.gap;
}

/** Whether an empty cell offers its "+". */
function offersCreate({ readOnly, loading, onCreate }: ScheduleGridProps): boolean {
  return !readOnly && !loading && Boolean(onCreate);
}

/**
 * The native `ScheduleGrid`: people as rows, days as columns, blocks in the
 * cells. The names stand still, and the days beside them scroll sideways when
 * they do not fit.
 *
 * Tap a "+" to create on that day, a block to open it, a name to act on the
 * person. The host scrolls it vertically. Dragging, the keyboard's moves and
 * their announcements are FUT-7828's.
 */
export function ScheduleGrid(props: ScheduleGridProps): React.JSX.Element {
  const { columns, groups, cell, corner, loading } = props;
  const testId = resolveTestId(props) ?? 'schedule-grid';
  const labels = resolveLabels(EN_US_SCHEDULE_GRID_LABELS, props.labels);
  const rows = groups.flatMap((group) => group.rows);
  const hasTotal = props.totalLabel !== undefined || rows.some((row) => row.total !== undefined);
  const { measureProps, width } = useGridWidth();
  const window = useWindowDimensions();
  // A box that never had a width (a tab not opened yet) says nothing about its columns: the window stands in.
  const measured = Boolean(width);
  const across = width || window.width;
  const look = useGridLook(across, columns.length, hasTotal);
  const heights = useRowHeights();
  const lines = linesOf(props, rows.length);

  const scroll = useScrollToDay({
    day: props.scrollToDay,
    dayCount: columns.length,
    drawn: lines === 'rows',
    measured,
    scrolls: look.layout.scrolls,
    step: look.scale(look.layout.day + M.gap),
    viewport: across - look.scale(look.layout.name + M.gap),
    contentWidth: look.scale(tracksWidth(look.layout, columns.length, hasTotal)),
  });

  const draw: GridDraw = {
    look,
    columns,
    totalLabel: hasTotal ? (props.totalLabel ?? '') : undefined,
    cell,
    context: {
      look,
      labels,
      canCreate: offersCreate(props),
      onCreate: props.onCreate,
      onBlockClick: props.onBlockClick,
      testId,
    },
    heights,
    testId,
  };
  return (
    <View testID={testId}>
      <View {...measureProps} />
      <View role="table" aria-label={props['aria-label']} aria-busy={loading ? true : undefined}>
        <GridPanes draw={draw} corner={corner} groups={groups} lines={lines} across={across} scroll={scroll} />
        {lines === 'none' ? <MessageRow draw={draw}>{props.error ? props.error : props.empty}</MessageRow> : null}
        {loading ? <VisuallyHidden>{labels.loading}</VisuallyHidden> : null}
      </View>
    </View>
  );
}

(ScheduleGrid as InlineLevel).inlineLevel = false;
