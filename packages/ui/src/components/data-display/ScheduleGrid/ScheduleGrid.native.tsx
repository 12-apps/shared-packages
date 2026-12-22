import * as React from 'react';
import { useWindowDimensions, View } from 'react-native';

import { EN_US_SCHEDULE_GRID_LABELS } from './ScheduleGrid.en-US';
import { SCHEDULE_GRID_METRICS as M } from './ScheduleGrid.metrics';
import { FittingGrid, ScrollingGrid, type GridLines } from './ScheduleGrid.panes.native';
import { MessageRow, type GridDraw } from './ScheduleGrid.parts.native';
import type { GridLook } from './ScheduleGrid.styles.native';
import type { ScheduleGridProps } from './ScheduleGrid.types.native';
import { scheduleGridLayout, trackCount } from './schedule-grid-layout';
import { useRowHeights } from './useRowHeights.native';
import { useScrollToDay } from './useScrollToDay.native';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { resolveLabels } from '../../../utils/resolve-labels';
import { useMeasure } from '../../layout/WidthQuery/useMeasure.native';
import { VisuallyHidden } from '../../utility/VisuallyHidden/VisuallyHidden.native';

/** How the grid is drawn `width` wide: its columns, and the px of its boxes on this device. */
function useGridLook(width: number, dayCount: number, hasTotal: boolean): GridLook {
  const theme = useUiTheme();
  const { fontScale } = useWindowDimensions();
  const factor = fontScale * theme.density.factor;
  return { theme, scale: (px) => px * factor, layout: scheduleGridLayout(width / factor, dayCount, hasTotal) };
}

/** The error wins over the skeleton, and both over the rows, as on the web. */
function linesOf(props: ScheduleGridProps, rowCount: number): GridLines {
  if (props.error) return 'none';
  if (props.loading) return 'loading';
  return rowCount > 0 ? 'rows' : 'none';
}

/**
 * The native `ScheduleGrid`: people as rows, days as columns, blocks in the
 * cells. While the days fit it is one line per person; when they do not, the
 * names stand still and the days scroll sideways beside them.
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
  const { measureProps, width } = useMeasure();
  const window = useWindowDimensions();
  // A box with no width yet (a hidden tab) says nothing about its columns: the window stands in.
  const measured = Boolean(width);
  const across = width || window.width;
  const look = useGridLook(across, columns.length, hasTotal);
  const heights = useRowHeights();
  const lines = linesOf(props, rows.length);

  const { scrolls, day, total } = look.layout;
  const tracks = columns.length * day + (hasTotal ? total : 0) + (trackCount(columns.length, hasTotal) - 2) * M.gap;
  const scroll = useScrollToDay({
    day: props.scrollToDay,
    dayCount: columns.length,
    drawn: lines === 'rows',
    measured,
    scrolls,
    step: look.scale(day + M.gap),
    contentWidth: look.scale(tracks),
  });

  const draw: GridDraw = {
    look,
    columns,
    totalLabel: hasTotal ? (props.totalLabel ?? '') : undefined,
    cell,
    context: {
      look,
      labels,
      canCreate: !props.readOnly && !loading && Boolean(props.onCreate),
      onCreate: props.onCreate,
      onBlockClick: props.onBlockClick,
      testId,
    },
    heights,
    testId,
  };
  const pane = { draw, corner, groups, lines };
  return (
    <View {...measureProps} testID={testId}>
      <View role="table" aria-label={props['aria-label']} aria-busy={loading ? true : undefined}>
        {scrolls ? <ScrollingGrid {...pane} across={across} scroll={scroll} /> : <FittingGrid {...pane} />}
        {lines === 'none' ? <MessageRow draw={draw}>{props.error ? props.error : props.empty}</MessageRow> : null}
        {loading ? <VisuallyHidden>{labels.loading}</VisuallyHidden> : null}
      </View>
    </View>
  );
}
