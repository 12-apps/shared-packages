import React, { useCallback, useMemo, useState } from 'react';
import {
  Animated,
  ScrollView,
  useWindowDimensions,
  View,
  type DimensionValue,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { EN_US_UI_LABELS } from '../../../en-US.labels';
import type { InlineLevel } from '../../../platform/inline-level';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { resolveLabels } from '../../../utils/resolve-labels';
import { rowReactKey } from '../../../utils/row-identity';
import { sortWordsOf } from '../DataGrid/DataGrid.sort-words';

import { stripeInk, TABLE_VARIANT_INK, type TableVariantInk } from './Table.ink';
import { layoutColumns } from './Table.layout';
import { TABLE_CHECKBOX_COLUMN_WIDTH, TABLE_VIRTUAL_HEIGHT } from './Table.metrics';
import { allRowKeys, drawnSections, rowKeyOf, tableRows, toggleSelection } from './Table.model';
import { hasHideableColumns } from './Table.responsive';
import type { ColumnConfig, TableDensity, TableLabels, TableProps, TableSection } from './Table.types.native';
import { BodyRow, callerContent, cellScaleCap, HeaderRow } from './TableParts.native';
import { ColumnMenu, useResponsiveColumns } from './TableColumns.native';
import { fitColumns } from './TableFit.native';
import { SectionHeading, type SidewaysScroll } from './TableSection.native';
import { EmptyState, LoadingRows } from './TableStates.native';
import { TableSurface } from './TableSurface.native';
import { VirtualRows } from './TableVirtual.native';
import { tableRowHeight, virtualHeight } from './Table.virtual';

export type { TableProps } from './Table.types.native';

const PX = /^(\d+(?:\.\d+)?)px$/;

/** `containerHeight` as native reads it: a number or `'Npx'` is design px on the type scale; `'N%'` is as given. */
export const scrollerHeight = (height: number | string | undefined, factor: number): DimensionValue | undefined => {
  if (height === undefined) return undefined;
  if (typeof height === 'number') return height * factor;
  const px = PX.exec(height.trim());
  return px ? Number(px[1]) * factor : (height as DimensionValue);
};

/** What every part of one table draws with: the theme, the copy, the density and the column widths. */
interface Drawn {
  theme: ReturnType<typeof useUiTheme>;
  labels: TableLabels;
  density: TableDensity;
  columns: ColumnConfig[];
  widths: number[];
  leading: number;
  testID: string;
  /** `variant="striped"`'s ink for the even rows. */
  stripeFill?: ReturnType<typeof stripeInk>;
  /** A virtual row's fixed height in dp. */
  rowHeight?: number;
  /** What holds a section's heading in sight. */
  sideways: SidewaysScroll;
}

/** The table's measured width and the column layout it gives. */
const useColumnLayout = (columns: ColumnConfig[], selectable: boolean, factor: number) => {
  const [available, setAvailable] = useState(0);
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    setAvailable(event.nativeEvent.layout.width);
  }, []);
  const leading = selectable ? TABLE_CHECKBOX_COLUMN_WIDTH * factor : 0;
  return { onLayout, leading, available, ...layoutColumns(columns, available, factor, leading) };
};

/** The sideways scroller's offset, followed only by a table with `sections`, whose headings stay in sight. */
const useSideways = (sectioned: boolean, { scrolls, total, available }: { scrolls: boolean; total: number; available: number }) => {
  const [x] = useState(() => new Animated.Value(0));
  const furthest = total - available;
  const onScroll = useCallback(
    // A bounce past either end moves the rows, never the heading off its own.
    (event: NativeSyntheticEvent<NativeScrollEvent>) =>
      x.setValue(Math.min(Math.max(event.nativeEvent.contentOffset.x, 0), furthest)),
    [x, furthest],
  );
  return {
    sideways: { x, shown: scrolls ? available : 0 },
    follow: sectioned ? { onScroll, scrollEventThrottle: 16 } : undefined,
  };
};

/** One body row: the caller's `renderRow`, else a `BodyRow`. */
const rowAt = (
  props: TableProps,
  drawn: Drawn,
  rowData: Record<string, unknown>,
  index: number,
  /** Its place among the rows the stripe counts. */
  stripeAt = index,
): React.ReactNode => {
  const { selectedRows = [], rowKeyExtractor, onSelectionChange, renderRow } = props;
  const key = rowKeyOf(rowData, index, rowKeyExtractor);
  const selected = selectedRows.includes(key);
  if (renderRow) return callerContent(renderRow(rowData, index, selected), drawn.theme, drawn.density);
  return (
    <BodyRow
      {...drawn}
      rowData={rowData}
      index={index}
      selectable={props.selectable === true}
      selected={selected}
      onSelect={next => onSelectionChange?.(toggleSelection(selectedRows, key, next))}
      onRowClick={props.onRowClick}
      renderCell={props.renderCell}
      stripeFill={stripeAt % 2 === 1 ? drawn.stripeFill : undefined}
      height={drawn.rowHeight}
      testID={props.rowTestId?.(rowData, index) ?? `${drawn.testID}-row-${index}`}
    />
  );
};

/** The loading or empty state in place of the rows, or nothing when there are rows. */
const rowsState = (props: TableProps, drawn: Drawn): React.ReactNode => {
  if (props.loading) {
    // As the web: any falsy node falls back to the default state.
    return props.loadingComponent ? callerContent(props.loadingComponent, drawn.theme, drawn.density) : <LoadingRows {...drawn} />;
  }
  if ((props.data ?? []).length === 0) {
    if (props.emptyStateComponent) return callerContent(props.emptyStateComponent, drawn.theme, drawn.density);
    return <EmptyState theme={drawn.theme} emptyText={props.emptyText} testID={drawn.testID} />;
  }
  return undefined;
};

/** A run of rows, the first at `start` among the table's rows and `lead` rows into the stripe's count. */
const rowRun = (props: TableProps, drawn: Drawn, rows: Record<string, unknown>[], start = 0, lead = 0): React.ReactNode =>
  rows.map((rowData, at) => (
    <React.Fragment key={rowReactKey(rowKeyOf(rowData, start + at, props.rowKeyExtractor))}>
      {rowAt(props, drawn, rowData, start + at, lead + at)}
    </React.Fragment>
  ));

/** The rows under their sections' headings; each section's stripe starts again, its heading counted, as on the web. */
const sectionRows = (props: TableProps, sections: TableSection[], drawn: Drawn): React.ReactNode =>
  drawnSections(sections).map(({ key, title, data, headed, start }) => (
    <React.Fragment key={key}>
      {headed && (
        <SectionHeading
          theme={drawn.theme}
          density={drawn.density}
          title={title}
          scroll={drawn.sideways}
          testID={`${drawn.testID}-section-${key}`}
        />
      )}
      {rowRun(props, drawn, data, start, headed ? 1 : 0)}
    </React.Fragment>
  ));

/** The body rows, or the loading or empty state in their place. */
const TableRows: React.FC<{ props: TableProps; drawn: Drawn }> = ({ props, drawn }) =>
  rowsState(props, drawn) ?? (props.sections ? sectionRows(props, props.sections, drawn) : rowRun(props, drawn, props.data ?? []));

/**
 * The header and rows: a plain column, or with `containerHeight` a scroller
 * whose header can stay put. `apart` draws the header above the scroller, as
 * `VirtualRows` does, so it never scrolls away.
 */
const TableGrid: React.FC<{
  total: number;
  height: DimensionValue | undefined;
  sticky: boolean;
  apart: boolean;
  testID: string;
  header: React.ReactNode;
  children: React.ReactNode;
}> = ({ total, height, sticky, apart, testID, header, children }) => {
  if (height === undefined) {
    return (
      <View style={{ width: total }}>
        {header}
        {children}
      </View>
    );
  }
  if (apart) {
    return (
      <View style={{ width: total, height }}>
        {header}
        <ScrollView testID={`${testID}-rows`} style={{ flex: 1 }}>
          {children}
        </ScrollView>
      </View>
    );
  }
  return (
    <ScrollView
      testID={`${testID}-rows`}
      style={{ width: total, height }}
      stickyHeaderIndices={sticky ? [0] : undefined}
    >
      {header}
      <View>{children}</View>
    </ScrollView>
  );
};

/** The scroller's height: `containerHeight`, else 400 with `virtualScrolling`; 0 counts as unset, as on the web. */
const boxHeight = (props: TableProps): number | string | undefined =>
  props.containerHeight || (props.virtualScrolling ? TABLE_VIRTUAL_HEIGHT : undefined);

/**
 * Whether the column menu shows: responsive, on a phone, not turned off, and
 * with columns the phone hides, even once the caller has shown them all again,
 * so the menu can hide one again (FUT-8634).
 */
const showsToggle = (props: TableProps, responsive: ReturnType<typeof useResponsiveColumns>): boolean =>
  props.responsive === true &&
  responsive.mobile &&
  props.showColumnToggle !== false &&
  hasHideableColumns(props.columnPriorities, (props.columns ?? []).length, 'mobile');

/** A height less the column bar's: a number loses it, a percent is left as given. */
const lessBar = (height: DimensionValue | undefined, bar: number): DimensionValue | undefined =>
  typeof height === 'number' ? Math.max(0, height - bar) : height;

/** The column bar's measured height, 0 until it lays out or while it is not drawn. */
const useBarHeight = (shown: boolean) => {
  const [measured, setMeasured] = useState(0);
  const onLayout = useCallback((event: LayoutChangeEvent) => setMeasured(event.nativeEvent.layout.height), []);
  return { height: shown ? measured : 0, onLayout };
};

/** The variant's stripe ink for the even rows, or none. */
const stripeFor = (props: TableProps): Drawn['stripeFill'] =>
  props.variant === 'striped' ? stripeInk(props.stripeColor ?? 'neutral') : undefined;

/** The test id the table and its parts are named from. */
const tableTestID = (props: TableProps): string => props.testID ?? props['data-testid'] ?? 'table';

/**
 * The caller's copy over the English pack, except the sort-state words: each one the caller leaves
 * out is in the language its `sortBy` speaks, so a Portuguese host never hears English words (FUT-8559).
 */
const tableLabels = (own?: Partial<TableLabels>): TableLabels => {
  const merged = resolveLabels(EN_US_UI_LABELS.table, own);
  return { ...merged, ...sortWordsOf({ ...own, sortBy: merged.sortBy }) };
};

/** The theme, copy, responsive columns and layout one table draws with. */
const useDrawn = (props: TableProps) => {
  const columns = props.columns ?? [];
  const theme = useUiTheme();
  const factor = theme.density.factor;
  const labels = tableLabels(props.labels);
  const density = props.density ?? 'normal';
  const responsive = useResponsiveColumns(columns, props.responsive === true, props.columnPriorities);
  const { fontScale } = useWindowDimensions();
  const windowHeight = virtualHeight(props);
  const pitch = tableRowHeight(props.rowHeight) * factor;
  // A virtual row's font-scale cap: there an amount stays on one line, drawn at that scale (FUT-8673).
  const cap = windowHeight === undefined ? undefined : cellScaleCap(theme, density, pitch);
  // Each column at least as wide as its widest amount or number (FUT-8543).
  const fitted = useMemo(
    () => fitColumns(responsive.visibleColumns, props.data ?? [], density, fontScale, cap),
    [responsive.visibleColumns, props.data, density, fontScale, cap],
  );
  const layout = useColumnLayout(fitted, props.selectable === true, factor);
  const { sideways, follow } = useSideways(props.sections !== undefined, layout);
  const drawn: Drawn = {
    theme,
    labels,
    density,
    columns: responsive.visibleColumns,
    widths: layout.widths,
    leading: layout.leading,
    testID: tableTestID(props),
    stripeFill: stripeFor(props),
    rowHeight: windowHeight === undefined ? undefined : pitch,
    sideways,
  };
  return { drawn, follow, responsive, layout, windowHeight, pitch, factor };
};

/** The header row, with its select-all wired to the caller's selection. */
const useHeader = (props: TableProps, drawn: Drawn, ink: TableVariantInk) => {
  const { data = [], selectedRows = [], onSelectionChange, rowKeyExtractor } = props;
  const onSelectAll = useCallback(
    (selected: boolean) => onSelectionChange?.(selected ? allRowKeys(data, rowKeyExtractor) : []),
    [data, onSelectionChange, rowKeyExtractor],
  );
  return (
    <HeaderRow
      {...drawn}
      ink={ink}
      sortable={props.sortable === true}
      sortConfig={props.sortConfig}
      onSortChange={props.onSortChange}
      selectable={props.selectable === true}
      selectedCount={selectedRows.length}
      rowCount={data.length}
      onSelectAll={onSelectAll}
      testID={`${drawn.testID}-header`}
    />
  );
};

/**
 * Whether the header stays above the rows' scroller: a virtual table's always
 * does, and one with `sections`, which draws every row, keeps to it. A percent
 * height is left to the scroller, as it may resolve to none.
 */
const headerApart = (props: TableProps, height: DimensionValue | undefined): boolean =>
  props.virtualScrolling === true && props.sections !== undefined && typeof height === 'number';

/** The rows under the header: a window of virtual rows, else the whole grid. */
const TableBody: React.FC<{
  props: TableProps;
  drawn: Drawn;
  header: React.ReactNode;
  total: number;
  windowHeight: number | undefined;
  pitch: number;
  factor: number;
  /** The column bar's height, which the rows give up so the table stays `containerHeight` tall. */
  bar: number;
}> = ({ props, drawn, header, total, windowHeight, pitch, factor, bar }) => {
  const height = lessBar(scrollerHeight(boxHeight(props), factor), bar);
  return windowHeight !== undefined && rowsState(props, drawn) === undefined ? (
    <VirtualRows
      props={props}
      height={Math.max(0, windowHeight * factor - bar)}
      pitch={pitch}
      width={total}
      testID={drawn.testID}
      header={header}
      renderAt={(rowData, index) => rowAt(props, drawn, rowData, index)}
    />
  ) : (
    <TableGrid
      total={total}
      height={height}
      sticky={props.stickyHeader === true}
      apart={headerApart(props, height)}
      testID={drawn.testID}
      header={header}
    >
      <TableRows props={props} drawn={drawn} />
    </TableGrid>
  );
};

/**
 * The native `Table` (FUT-7903 and FUT-7904): a header, rows, sorting, row
 * selection, the loading and empty states, virtual rows, responsive columns
 * with their menu, and the variants and effects, on react-native views.
 *
 * Native has no `<table>`, so the columns are laid out here: the view measures
 * its width, `layoutColumns` gives each column one width, and the header and
 * every row draw their cells at it, so they line up. A table wider than the
 * screen scrolls sideways; with `containerHeight` the rows scroll under the
 * header, which stays put when `stickyHeader` is set. With `virtualScrolling`
 * and a numeric `containerHeight` only a window of rows is mounted.
 */
export const Table: React.FC<TableProps> = own => {
  // Sections are read as one run of rows everywhere but in the body, which draws them apart.
  const { sections, data } = own;
  const rows = useMemo(() => tableRows({ sections, data }), [sections, data]);
  const props = sections ? { ...own, data: rows } : own;
  const { drawn, follow, responsive, layout, windowHeight, pitch, factor } = useDrawn(props);
  const { testID, labels } = drawn;
  const ink = TABLE_VARIANT_INK[props.variant ?? 'default'];
  const toggle = showsToggle(props, responsive);
  const bar = useBarHeight(toggle);
  const header = useHeader(props, drawn, ink);
  return (
    <View
      testID={testID}
      role="table"
      aria-label={props['aria-label']}
      style={props.style}
      onLayout={layout.onLayout}
    >
      <TableSurface ink={ink} glow={props.glow === true} pulse={props.pulse === true} testID={testID}>
        {toggle && (
          <ColumnMenu
            columns={props.columns ?? []}
            hidden={responsive.hidden}
            onChange={responsive.setHidden}
            labels={labels}
            onLayout={bar.onLayout}
            testID={testID}
          />
        )}
        <ScrollView
          testID={`${testID}-scroll`}
          horizontal
          scrollEnabled={layout.scrolls}
          showsHorizontalScrollIndicator={layout.scrolls}
          {...follow}
        >
          <TableBody
            props={props}
            drawn={drawn}
            header={header}
            total={layout.total}
            windowHeight={windowHeight}
            pitch={pitch}
            factor={factor}
            bar={bar.height}
          />
        </ScrollView>
      </TableSurface>
    </View>
  );
};

(Table as InlineLevel).inlineLevel = false;
