import * as React from 'react';
import { Platform, useWindowDimensions, View, type GestureResponderEvent } from 'react-native';

import { withRoomForHours } from './hours-room.native';
import { abilitiesOf } from './schedule-grid-drag';
import { EN_US_GRID_WORDS } from './schedule-grid-words.native';
import { handleGridKey, stepBlock } from './ScheduleGrid.keyboard';
import { SCHEDULE_GRID_METRICS as M } from './ScheduleGrid.metrics';
import { GridPanes, type GridLines } from './ScheduleGrid.panes.native';
import { MessageRow, type GridDraw } from './ScheduleGrid.parts.native';
import type { GridLook } from './ScheduleGrid.styles.native';
import type { ScheduleGridProps } from './ScheduleGrid.types.native';
import { scheduleGridLayout, trackCount } from './schedule-grid-layout';
import { useAnnouncer } from './useAnnouncer';
import { useGridFocus } from './useGridFocus.native';
import { mouseDown, useGridGestures } from './useGridGestures.native';
import { useGridWidth } from './useGridWidth.native';
import { useRowHeights } from './useRowHeights.native';
import { useRowPlaces } from './useRowPlaces.native';
import { useScrollToDay } from './useScrollToDay.native';
import { useAnnouncement } from '../../../platform/announce.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId } from '../../../platform/test-id';
import { touchDrags } from '../../../platform/touch-drag';
import { webKeyDownCapture } from '../../../platform/web-keys';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { resolveLabels } from '../../../utils/resolve-labels';
import { VisuallyHidden } from '../../utility/VisuallyHidden/VisuallyHidden.native';

const IS_WEB = Platform.OS === 'web';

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

/**
 * The native `ScheduleGrid`: people as rows, days as columns, blocks in the
 * cells. The names stand still, and the days beside them scroll sideways when
 * they do not fit.
 *
 * Tap a "+" to create on that day, a block to open it, a name to act on the
 * person. The host scrolls it vertically. With `touchDrag` a long press drags,
 * as a mouse does in a browser. The web's keys work in a browser; on a device a
 * screen reader's actions move and copy a block, and each result is said.
 */
export function ScheduleGrid(props: ScheduleGridProps): React.JSX.Element {
  const { columns, groups, cell, corner, loading, onCreate, onCopy, onMove } = props;
  const testId = resolveTestId(props) ?? 'schedule-grid';
  const labels = resolveLabels(EN_US_GRID_WORDS, props.labels);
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
    gap: look.scale(M.gap),
    viewport: across - look.scale(look.layout.name + M.gap),
    contentWidth: look.scale(tracksWidth(look.layout, columns.length, hasTotal)),
  });

  const root = React.useRef<View | null>(null);
  const frame = React.useRef<View | null>(null);
  const places = useRowPlaces();
  const can = abilitiesOf(props);
  const focus = useGridFocus(root);
  const { text: said, say } = useAnnouncer();
  useAnnouncement(said, 'polite');
  const gestures = useGridGestures({
    root,
    frame,
    handlers: { cell, onCreate, onCopy, onMove },
    touchOn: touchDrags(props.touchDrag, window.width) && (can.create || can.copy || can.move),
    places,
    tracks: {
      dayCount: columns.length,
      gap: look.scale(M.gap),
      total: hasTotal ? look.scale(look.layout.total) : 0,
      names: look.scale(look.layout.name + M.gap),
    },
  });
  const { touch } = gestures;
  const cancelDrag = (): void => {
    touch.cancel();
    say(labels.dragCancelled);
  };
  const keys = { root: root.current, rows, columns, cell, can, onCopy, onMove, labels, say, follow: focus.follow };

  const draw: GridDraw = {
    look,
    columns,
    totalLabel: hasTotal ? (props.totalLabel ?? '') : undefined,
    cell,
    context: {
      look,
      labels,
      can,
      gestures,
      grips: (IS_WEB || gestures.touchOn) && look.layout.name !== M.nameColumn.narrow,
      focus,
      bringOut: scroll.bringOut,
      step: (place, gesture, days) => stepBlock(keys, place, gesture, days),
      cancelDrag,
      createPreview: props.createPreview,
      onCreate,
      onBlockClick: props.onBlockClick,
      testId,
    },
    heights,
    places,
    testId,
  };
  return (
    <View testID={testId}>
      <View {...measureProps} />
      <View
        {...touch.surfaceProps}
        {...mouseDown(focus.forget)}
        {...webKeyDownCapture((event) => {
          focus.forget();
          if (can.create) focus.key(event);
          handleGridKey(event, { ...keys, root: root.current });
        })}
        ref={root}
        onTouchStart={(event: GestureResponderEvent) => {
          focus.forget();
          touch.surfaceProps.onTouchStart?.(event);
        }}
        onAccessibilityEscape={touch.held ? cancelDrag : undefined}
        role="table"
        aria-label={props['aria-label']}
        aria-busy={loading ? true : undefined}
        style={touch.surfaceStyle}
      >
        <GridPanes draw={draw} corner={corner} groups={groups} lines={lines} across={across} scroll={scroll} frame={frame} />
        {lines === 'none' ? <MessageRow draw={draw}>{props.error ? props.error : props.empty}</MessageRow> : null}
        {loading ? <VisuallyHidden>{labels.loading}</VisuallyHidden> : null}
      </View>
      <View role="status" aria-live="polite" testID={`${testId}-live`}>
        {said ? <VisuallyHidden>{said}</VisuallyHidden> : null}
      </View>
    </View>
  );
}

(ScheduleGrid as InlineLevel).inlineLevel = false;
