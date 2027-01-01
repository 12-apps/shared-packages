/**
 * The DataGrid's STATE, in one hook.
 *
 * The component used to hold all of it inline, which made its body 700 lines
 * long and put the row pipeline, the virtualization window and the JSX in one
 * scope where any of them could reach any other. Split out, each piece is a
 * hook with named inputs and the render is left with nothing to do but render.
 *
 * Controlled/uncontrolled is resolved in ONE place per feature: a caller that
 * passes `sorting.sortBy` owns the sort, and a caller that does not gets the
 * internal state — the component never holds a second, divergent copy.
 */
import { useTheme } from '@mui/material/styles/index.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';

import { rem, remPx } from '../../../tokens/relative';

import { useGridState, type GridState } from './DataGrid.state';
import type { DataGridProps } from './DataGrid.types';

/** Rows rendered on either side of the window, so a fast scroll stays filled. */
const OVERSCAN_COUNT = 20;
/** The initial (and reset) window size, before a scroll has measured anything. */
const INITIAL_WINDOW = 50;
/** Re-window only past this much drift, so a scroll is not one setState per pixel. */
const WINDOW_DRIFT = 5;

/** Which id is being edited, or `null`. */
export interface EditingCell {
  rowId: string | number;
  colId: string;
}

/** The visible slice of a virtualized body. */
export interface VisibleRange {
  start: number;
  end: number;
}

/**
 * Everything the render needs, and nothing it has to derive: the neutral
 * {@link GridState} (shared with the native build) plus the web's own
 * `rem()` geometry, DOM scroll window and edit cell.
 */
export interface DataGridModel<T extends Record<string, unknown>> extends GridState<T> {
  containerRef: React.RefObject<HTMLDivElement | null>;
  /** A row's height as CSS: the design height, density applied, through `rem`. */
  rowHeight: string;
  /**
   * The same height in px (`remPx`) — what the window divides `scrollTop` by.
   * One design number drawn two ways, so the rows and the window never disagree.
   */
  rowPitch: number;
  visibleRows: T[];
  visibleRange: VisibleRange;
  editingCell: EditingCell | null;
  setEditingCell: (cell: EditingCell | null) => void;
  onScroll: (event: React.UIEvent<HTMLDivElement>) => void;
}

/**
 * The virtualization window and the scroll handler that moves it. `rowPitch` is
 * px, like the `scrollTop` and `clientHeight` it is divided into.
 *
 * Throttled through `requestAnimationFrame`, and only committed once the window
 * has drifted meaningfully — a `setState` per scroll event re-renders every
 * visible row for a movement the eye cannot see.
 */
function useRowWindow(
  rowCount: number,
  rowPitch: number,
  enabled: boolean,
): { range: VisibleRange; onScroll: (event: React.UIEvent<HTMLDivElement>) => void } {
  const [range, setRange] = useState<VisibleRange>({ start: 0, end: INITIAL_WINDOW });
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (rowCount < range.end) setRange({ start: 0, end: Math.min(INITIAL_WINDOW, rowCount) });
  }, [rowCount, range.end]);

  useEffect(
    () => () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    },
    [],
  );

  const onScroll = useCallback(
    (event: React.UIEvent<HTMLDivElement>) => {
      if (!enabled) return;
      const { scrollTop, clientHeight } = event.currentTarget;
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      rafRef.current = window.requestAnimationFrame(() => {
        const first = Math.floor(scrollTop / rowPitch);
        const visible = Math.ceil(clientHeight / rowPitch);
        const start = Math.max(0, first - OVERSCAN_COUNT);
        const end = Math.min(first + visible + OVERSCAN_COUNT, rowCount);
        setRange((current) =>
          Math.abs(start - current.start) > WINDOW_DRIFT ||
          Math.abs(end - current.end) > WINDOW_DRIFT
            ? { start, end }
            : current,
        );
        rafRef.current = null;
      });
    },
    [enabled, rowPitch, rowCount],
  );

  return { range, onScroll };
}

export function useDataGridModel<T extends Record<string, unknown>>(
  props: DataGridProps<T>,
): DataGridModel<T> {
  const theme = useTheme();
  const containerRef = useRef<HTMLDivElement>(null);
  const [editingCell, setEditingCell] = useState<EditingCell | null>(null);
  // The neutral half (rows, sort, flags, density) is shared with the native
  // build; the type scale applies once here, through `rem()`.
  const state = useGridState(props);
  const rowPitch = remPx(theme, state.designRowHeight);
  const { range, onScroll } = useRowWindow(state.processedRows.length, rowPitch, state.virtualized);

  return {
    ...state,
    containerRef,
    rowHeight: rem(theme, state.designRowHeight),
    rowPitch,
    visibleRows: state.virtualized
      ? state.processedRows.slice(range.start, range.end)
      : state.processedRows,
    visibleRange: range,
    editingCell,
    setEditingCell,
    onScroll,
  };
}
