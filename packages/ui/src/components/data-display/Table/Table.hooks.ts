import { useTheme } from '@mui/material/styles/index.js';
import useMediaQuery from '@mui/material/useMediaQuery/index.js';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';

// A server render has no layout to measure, and React warns about
// `useLayoutEffect` there; the effect below only measures, so on the server
// it can be a plain (never-run) effect.
const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

import { remPx } from '../../../tokens/relative';

import { FIXED_CELL, keepBeside } from './Table.beside';
import type { ColumnConfig, TableProps, VirtualWindow } from './Table.types';
import {
  TABLE_DEFAULTS,
  definedProps,
  headerRefFor,
  resolveTableDensity,
  tableRowHeight,
  virtualHeight,
} from './Table.helpers';
import { allRowKeys, tableRows, toggleSelection } from './Table.model';
import { priorityHidden, widthClassOf } from './Table.responsive';
import { SHOWN_WIDTH } from './TableCellLook';

/**
 * The virtual window. `rowHeight` and `containerHeight` are design px: the
 * window is computed in the px `scrollTop` is measured in (`remPx`), and what it
 * hands back to draw with stays in design px (`offsetY`, `trailingPx` — the
 * spacer rows either side of the window), so the rows and the window share one
 * pitch at any type scale.
 *
 * The scroller holds the header as well as the body, so the `<tbody>` starts
 * the header's height into it. That height is measured once after mount, and
 * again from a `ResizeObserver` on `headerRef` whenever it changes —
 * `handleScroll` also measures it on every scroll, so a scroll still carries
 * the latest height, but nothing depends on that any more (FUT-2678: a
 * resize with no scroll event used to leave the window off until the next
 * one). The window subtracts the measured height before dividing by the pitch
 * (FUT-2658).
 */
export const useVirtualScrolling = (
  data: Record<string, unknown>[],
  rowHeight: number,
  containerHeight: number,
  overscan: number = 5,
  headerRef?: React.RefObject<HTMLElement | null>,
) => {
  const theme = useTheme();
  // Both live px, as the browser measures them.
  const [scroll, setScroll] = useState({ scrollTop: 0, headerPx: 0 });

  const measureHeader = useCallback(() => {
    setScroll((prev) => {
      const headerPx = headerRef?.current?.offsetHeight ?? 0;
      return headerPx === prev.headerPx ? prev : { ...prev, headerPx };
    });
  }, [headerRef]);

  // Once after mount, so a header measured before any scroll or resize is
  // still right the first time the window is drawn.
  useIsomorphicLayoutEffect(() => {
    measureHeader();
  }, [measureHeader]);

  // Then on every change the header makes on its own: a responsive column
  // hidden or shown, a label wrapping at a new width, a web font loading, a
  // `density` change. Where `ResizeObserver` is undefined, only the mount
  // measurement above and `handleScroll` below still apply.
  useEffect(() => {
    const header = headerRef?.current;
    if (!header || typeof ResizeObserver === 'undefined') return undefined;

    const observer = new ResizeObserver(() => measureHeader());
    observer.observe(header);
    return () => observer.disconnect();
  }, [headerRef, measureHeader]);

  const visibleItems = useMemo((): VirtualWindow => {
    const pitch = remPx(theme, rowHeight);
    const bodyScrollTop = Math.max(0, scroll.scrollTop - scroll.headerPx);
    const startIndex = Math.floor(bodyScrollTop / pitch);
    const endIndex = Math.min(
      data.length,
      Math.ceil((bodyScrollTop + remPx(theme, containerHeight)) / pitch)
    );
    
    const start = Math.max(0, startIndex - overscan);
    const end = Math.min(data.length, endIndex + overscan);
    
    return {
      startIndex: start,
      endIndex: end,
      items: data.slice(start, end),
      offsetY: start * rowHeight,
      trailingPx: (data.length - end) * rowHeight,
    };
  }, [data, rowHeight, containerHeight, scroll, overscan, theme]);

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    setScroll({
      scrollTop: e.currentTarget.scrollTop,
      headerPx: headerRef?.current?.offsetHeight ?? 0,
    });
  }, [headerRef]);

  return { visibleItems, handleScroll };
};

// Responsive Hook

const useResponsive = (
  columns: ColumnConfig[],
  columnPriorities?: number[]
) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const isTablet = useMediaQuery(theme.breakpoints.down('lg'));
  
  const [hiddenColumns, setHiddenColumns] = useState<number[]>([]);
  const [columnMenuAnchor, setColumnMenuAnchor] = useState<null | HTMLElement>(null);

  useEffect(() => {
    if (!columnPriorities) return;
    
    const columnsToHide = priorityHidden(columnPriorities, columns.length, widthClassOf(isMobile, isTablet));
    
    setHiddenColumns(columnsToHide);
  }, [isMobile, isTablet, columnPriorities, columns.length]);

  const visibleColumns = columns.filter((_, index) => !hiddenColumns.includes(index));

  return {
    visibleColumns,
    hiddenColumns,
    isMobile,
    columnMenuAnchor,
    setColumnMenuAnchor,
    setHiddenColumns,
  };
};

// Enhanced Table Header Component
// Visible/hidden column split for responsive mode, plus row selection.
export const useTableSelection = ({
  columns,
  data,
  responsive,
  columnPriorities,
  selectedRows,
  rowKeyExtractor,
  onSelectionChange,
}: {
  columns?: ColumnConfig[];
  data: TableProps['data'];
  responsive?: boolean;
  columnPriorities?: number[];
  selectedRows: (string | number)[];
  rowKeyExtractor?: (row: Record<string, unknown>, index: number) => string | number;
  onSelectionChange?: TableProps['onSelectionChange'];
}) => {
    
  // Use responsive hook if responsive mode is enabled
  const {
    visibleColumns,
    hiddenColumns,
    isMobile,
    columnMenuAnchor,
    setColumnMenuAnchor,
    setHiddenColumns,
  } = useResponsive(
    columns || [],
    responsive ? columnPriorities : undefined
  );

  // Handle selection changes
  const handleSelectionChange = useCallback((rowKey: string | number, selected: boolean) => {
    if (!onSelectionChange) return;
    
    onSelectionChange(toggleSelection(selectedRows, rowKey, selected));
  }, [selectedRows, onSelectionChange]);

  const handleSelectAll = useCallback((selected: boolean) => {
    if (!onSelectionChange || !data) return;
    
    if (selected) {
      onSelectionChange(allRowKeys(data, rowKeyExtractor));
    } else {
      onSelectionChange([]);
    }
  }, [data, onSelectionChange, rowKeyExtractor]);

  // Loading state

  return {
    visibleColumns,
    hiddenColumns,
    isMobile,
    columnMenuAnchor,
    setColumnMenuAnchor,
    setHiddenColumns,
    handleSelectionChange,
    handleSelectAll,
  };
};

/**
 * The caller's props over the defaults, with the density resolved. Sections are
 * read as one run of rows everywhere but in the body, which draws them apart.
 */
export const useResolvedTable = (props: TableProps): TableProps => {
  const { sections, data } = props;
  const rows = useMemo(() => tableRows({ sections, data }), [sections, data]);
  const resolved = { ...TABLE_DEFAULTS, ...definedProps(props) } as TableProps;
  // Never from the theme (FUT-2886) — see `resolveTableDensity`.
  return { ...resolved, density: resolveTableDensity(resolved.density), data: rows };
};

/** The resolved table's virtual window and the scroll that moves it; neither when the table has none. */
export const useTableWindow = (table: TableProps, headRef: RefObject<globalThis.HTMLTableSectionElement | null>) => {
  const windowHeight = virtualHeight(table);
  const { visibleItems, handleScroll } = useVirtualScrolling(
    table.data ?? [],
    tableRowHeight(table.rowHeight) || 40,
    windowHeight ?? 400,
    table.overscan,
    headerRefFor(windowHeight, headRef),
  );
  return windowHeight ? { virtualWindow: visibleItems, onScroll: handleScroll } : {};
};

/** What the browser leaves clear at the scroller's edge when it scrolls to what takes focus. */
const CLEAR_OF_FIXED = 'scroll-padding-inline-start';

const measuredPx = (width: number): string => `${width}px`;

/**
 * Keeps the width the scroller shows (its scrollbar left out) in `SHOWN_WIDTH`,
 * for a section's heading to wrap in: the window's width is not it, in a panel
 * or a column narrower than the window. A variable, so a resize draws nothing
 * again; not a container query, whose containment would give a table in a
 * parent that fits its content no width at all. Only a table with `sections`
 * or a `fixed` column is measured. A fixed column's own width is kept clear
 * too, so the browser brings a focused control out beside it, never under it.
 */
export const useShownWidth = (needed: boolean, fixed: boolean): RefObject<HTMLDivElement | null> => {
  const scroller = useRef<HTMLDivElement>(null);
  useIsomorphicLayoutEffect(() => {
    const element = scroller.current;
    if (!needed || !element) return undefined;
    let held: HTMLElement | null = null;
    const measure = (): void => {
      element.style.setProperty(SHOWN_WIDTH, measuredPx(element.clientWidth));
      if (!fixed) return;
      const now = element.querySelector<HTMLElement>(`thead [${FIXED_CELL}]`);
      // The column held may change: the cell that left says so, its size gone, and the new one is followed.
      if (now !== held) {
        if (held) observer?.unobserve(held);
        if (now) observer?.observe(now);
        held = now;
      }
      element.style.setProperty(CLEAR_OF_FIXED, measuredPx(now?.offsetWidth ?? 0));
    };
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    measure();
    observer?.observe(element);
    const letGo = fixed ? keepBeside(element, () => held?.offsetWidth ?? 0) : undefined;
    return () => {
      letGo?.();
      observer?.disconnect();
      element.style.removeProperty(SHOWN_WIDTH);
      element.style.removeProperty(CLEAR_OF_FIXED);
    };
  }, [needed, fixed]);
  return scroller;
};
