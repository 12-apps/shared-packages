'use client';

import Box from '@mui/material/Box/index.js';
import React, { useRef } from 'react';

import { resolveLabels } from '../../../utils/resolve-labels';
import { abilitiesOf, standsOn } from './schedule-grid-drag';
import { EN_US_SCHEDULE_GRID_LABELS } from './ScheduleGrid.en-US';
import { handleGridKey } from './ScheduleGrid.keyboard';
import { GridBody, GridHeader } from './ScheduleGrid.parts';
import { frameSx, headerSx, rootSx, rowGridSx, scrollSx, SR_ONLY_SX } from './ScheduleGrid.styles';
import type { ScheduleGridProps } from './ScheduleGrid.types';
import { useAnnouncer } from './useAnnouncer';
import { useFollowFocus } from './useFollowFocus';
import { useGridDrag } from './useGridDrag';
import { useNamesPinned } from './useNamesPinned';
import { useScrollToDay } from './useScrollToDay';
import { useSidewaysScroll } from './useSidewaysScroll';
import { OnPageTheme } from '../../../provider/PageTheme';

/** The body shows the days' rows: not the skeleton, the host's error or its empty state. */
function daysDrawn(props: ScheduleGridProps, rowCount: number): boolean {
  return !props.loading && !props.error && rowCount > 0;
}

/**
 * People (or resources) as rows, days as columns, and blocks with a start and
 * an end in the cells — the week grid of a staff schedule (FUT-3825).
 *
 * Click an empty cell to create on that day; drag across empty cells of a row
 * to create on each; drag a block's edge grip along its row to copy it; drag
 * its middle to move it to another day or row; click it to open it. Touch
 * scrolls and never drags. Every gesture has a keyboard twin.
 *
 * The grid reports gestures; the hours, limits and refusals are the host's.
 */
export function ScheduleGrid(props: ScheduleGridProps): React.JSX.Element {
  const { columns, groups, cell, onCreate, onCopy, onMove } = props;
  const testId = props.dataTestId ?? 'schedule-grid';
  const labels = resolveLabels(EN_US_SCHEDULE_GRID_LABELS, props.labels);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const { text: announcement, say } = useAnnouncer();
  const focus = useFollowFocus(rootRef);
  const can = abilitiesOf(props);
  const dragApi = useGridDrag(rootRef, { cell, can, stands: (drag) => standsOn(props, drag), onCreate, onCopy, onMove });
  const rows = groups.flatMap((group) => group.rows);
  const hasTotal = props.totalLabel !== undefined || rows.some((row) => row.total !== undefined);
  const rowSx = rowGridSx(columns.length, hasTotal);

  const namesOnPage = useNamesPinned(rootRef);
  const headRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const sideways = useSidewaysScroll(headRef, bodyRef);
  useScrollToDay(headRef, bodyRef, { day: props.scrollToDay, dayCount: columns.length, drawn: daysDrawn(props, rows.length) }, sideways.follow);

  const onKeyDown = (event: React.KeyboardEvent): void => {
    sideways.release();
    focus.forget();
    if (!rootRef.current) return;
    if (can.create) focus.followCreate(event);
    handleGridKey(event, { root: rootRef.current, rows, columns, cell, can, onCopy, onMove, labels, say, follow: focus.follow });
  };

  return (
    <Box sx={rootSx} data-testid={testId}>
      <Box
        ref={rootRef}
        role="table"
        aria-label={props['aria-label']}
        aria-busy={props.loading || undefined}
        aria-description={props.loading ? labels.loading : undefined}
        sx={frameSx(columns.length, hasTotal)}
        onKeyDown={onKeyDown}
        onPointerDownCapture={focus.forget}
        onClickCapture={can.create ? focus.followClickCreate : undefined}
      >
        {/* The header row sits outside the sideways scroller, so it sticks to the page; it follows the days sideways. */}
        <Box ref={headRef} role="none" sx={headerSx(props.stickyTop ?? 0)} data-sg-head="" data-testid={`${testId}-head`} onWheel={sideways.forwardWheel}>
          <OnPageTheme><GridHeader columns={columns} totalLabel={hasTotal ? (props.totalLabel ?? '') : undefined} corner={props.corner} rowSx={rowSx} testId={testId} /></OnPageTheme>
        </Box>
        <Box ref={bodyRef} role="none" sx={scrollSx} data-sg-scroll="" data-testid={`${testId}-scroll`} onScroll={sideways.follow}
          onFocus={sideways.bringOut}
          onPointerDownCapture={sideways.press}
        >
          <GridBody grid={props} rows={rows} rowSx={rowSx} hasTotal={hasTotal} can={can} dragApi={dragApi} namesOnPage={namesOnPage} labels={labels} testId={testId} />
        </Box>
      </Box>
      <Box sx={SR_ONLY_SX} aria-live="polite" role="status" data-testid={`${testId}-live`}>
        {announcement}
      </Box>
    </Box>
  );
}
