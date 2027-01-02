import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';

import { webAria } from '../../../platform/aria';
import type { InlineLevel } from '../../../platform/inline-level';
import { webData } from '../../../platform/web-data';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box.native';
import type { ContainerWidths } from '../../layout/Box/box-below';
import { useContainerWidths } from '../../layout/Box/box-container.native';
import { windowFor } from '../../utility/VirtualList/VirtualList.native';

import { fitGridColumns, gridScaleCap } from './DataGrid.cell.native';
import { layoutGridColumns } from './DataGrid.layout';
import { GRID_CONTROL_COLUMN_WIDTH, GRID_HEADER_HEIGHT, GRID_NATIVE_OVERSCAN, GRID_VIRTUAL_ROWS_IN_VIEW } from './DataGrid.metrics';
import { GRID_TYPE_DENSITY, GridHeaderRow, type GridDrawn } from './DataGrid.parts.native';
import { rowKeyOf } from './DataGrid.row-key';
import { GridBodyRow } from './DataGrid.row.native';
import { useGridState, type GridState } from './DataGrid.state';
import { GridEmpty, GridError, GridLoading, type PlaceholderChrome } from './DataGrid.states.native';
import type { DataGridProps } from './DataGrid.props.native';
import { ownWords } from '../../../platform/words-around';

export type { DataGridProps } from './DataGrid.props.native';

/** The grid's measured box: its width lays the columns out, its height sizes a virtual body. */
const useMeasured = () => {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize(current => (current.width === width && current.height === height ? current : { width, height }));
  }, []);
  return { size, onLayout };
};

/** A plain body: every row drawn, under a header that stays put while the rows scroll when `sticky`. */
const PlainBody = <T extends Record<string, unknown>>({ drawn, sticky }: { drawn: GridDrawn<T>; sticky: boolean }) => {
  const rows = drawn.state.processedRows.map((row, index) => (
    <GridBodyRow key={rowKeyOf(drawn.state.rowIdAt, row, index)} drawn={drawn} row={row} index={index} />
  ));
  return (
    <ScrollView testID={`${drawn.testID}-rows`} stickyHeaderIndices={sticky ? [0] : undefined}>
      <GridHeaderRow drawn={drawn} />
      <View>{rows}</View>
    </ScrollView>
  );
};

/**
 * A virtual body on React Native's own virtualization (`FlatList`): every row
 * is exactly one pitch tall, so a row's offset is its index times the pitch
 * while no row is expanded (an expanded row's detail has its own height).
 */
const VirtualBody = <T extends Record<string, unknown>>({ drawn, viewport }: { drawn: GridDrawn<T>; viewport: number }) => {
  const { state, props, rowHeight } = drawn;
  const anyExpanded = state.expandedRowIdsSet.size > 0;
  const rowsInView = Math.ceil(viewport / rowHeight);
  return (
    <View style={{ height: viewport + (props.headerHeight ?? GRID_HEADER_HEIGHT) * drawn.theme.density.factor }}>
      <GridHeaderRow drawn={drawn} />
      <FlatList
        testID={`${drawn.testID}-rows`}
        style={{ flex: 1 }}
        data={state.processedRows}
        keyExtractor={(row, index) => rowKeyOf(state.rowIdAt, row, index)}
        extraData={[state.selectedRowIdsSet, state.expandedRowIdsSet]}
        renderItem={({ item, index }) => <GridBodyRow drawn={drawn} row={item} index={index} />}
        getItemLayout={anyExpanded ? undefined : (_, index) => ({ length: rowHeight, offset: rowHeight * index, index })}
        {...windowFor(viewport, rowsInView, rowHeight, GRID_NATIVE_OVERSCAN)}
      />
    </View>
  );
};

/** A virtual body's viewport: the grid's own height less the header when the caller set one, else a fixed run of rows. */
const viewportOf = (bounded: boolean, measured: number, header: number, rowHeight: number): number =>
  bounded && measured > header ? measured - header : GRID_VIRTUAL_ROWS_IN_VIEW * rowHeight;

/** The loading, error or empty placeholder the grid shows instead of rows, in that order; null when it has rows. */
const placeholderOf = <T extends Record<string, unknown>>(
  props: DataGridProps<T>,
  state: GridState<T>,
  chrome: PlaceholderChrome,
): React.JSX.Element | null => {
  if (props.loading) return <GridLoading {...chrome} />;
  if (props.error) return <GridError {...chrome} error={props.error} />;
  if (state.processedRows.length === 0) {
    return <GridEmpty {...chrome} emptyState={props.emptyState} emptyText={props.emptyText} />;
  }
  return null;
};

/** How many control columns lead each row: the checkbox when rows select, the chevron when they expand. */
const controlCount = <T extends Record<string, unknown>>(props: DataGridProps<T>): number =>
  ((props.selection?.mode ?? 'none') !== 'none' ? 1 : 0) + (props.expansion ? 1 : 0);

/** What a grid is drawn at: its measured width, the reader's font scale, and each column's fitted floor. */
interface GridMeasure {
  width: number;
  fontScale: number;
  fitted: readonly (number | undefined)[];
  containers: ContainerWidths;
}

/** Everything one grid draws with, from its theme, state and measure. */
const drawGrid = <T extends Record<string, unknown>>(
  theme: UiTheme,
  props: DataGridProps<T>,
  state: GridState<T>,
  testID: string,
  { width, fontScale, fitted, containers }: GridMeasure,
) => {
  const factor = theme.density.factor;
  const control = GRID_CONTROL_COLUMN_WIDTH * factor;
  const controls = controlCount(props);
  const { widths, total, scrolls } = layoutGridColumns(state.visibleColumns, width, factor, control * controls, fitted, containers);
  const rowHeight = state.designRowHeight * factor;
  const drawn: GridDrawn<T> = {
    theme,
    props,
    state,
    widths,
    control,
    type: GRID_TYPE_DENSITY[state.density],
    testID,
    rowHeight,
    fixed: state.virtualized,
    fontScale,
  };
  const header = (props.headerHeight ?? GRID_HEADER_HEIGHT) * factor;
  const bounded = StyleSheet.flatten(props.style)?.height !== undefined;
  return { drawn, controls, total, scrolls, header, bounded };
};

/**
 * The native `DataGrid` (FUT-7813): the web grid's rows, sorting, filtering,
 * paging, selection, expansion and pinned row, on react-native views and the
 * same neutral state (`useGridState`).
 *
 * Native has no `<table>`: the grid measures its width and gives each column
 * one width (`layoutGridColumns`), so the header and every row line up; a grid
 * wider than the screen scrolls sideways. Past `VIRTUALIZATION_THRESHOLD` rows
 * the body is a `FlatList` at a fixed row pitch, where text wraps only as far
 * as the row allows and a number is never cut.
 */
export const DataGrid = <T extends Record<string, unknown> = Record<string, unknown>>(
  props: DataGridProps<T>,
): React.JSX.Element => {
  const theme = useUiTheme();
  const state = useGridState(props);
  const { size, onLayout } = useMeasured();
  const { fontScale } = useWindowDimensions();
  const containers = useContainerWidths();
  const type = GRID_TYPE_DENSITY[state.density];
  // A virtual row's font-scale cap: there an amount stays on one line, drawn at that scale.
  const cap = state.virtualized ? gridScaleCap(theme, type, state.designRowHeight * theme.density.factor) : undefined;
  // Each amount column at least as wide as its widest amount, at the scale it is drawn at (FUT-8673).
  const fitted = useMemo(
    () => fitGridColumns(state.visibleColumns, state.processedRows, type, fontScale, cap, containers),
    [state.visibleColumns, state.processedRows, type, fontScale, cap, containers],
  );
  const testID = props.testID ?? props['data-testid'] ?? 'datagrid';
  const ariaLabel = props.ariaLabel ?? props.copy.gridLabel;
  const placeholder = placeholderOf(props, state, { theme, testID, ariaLabel, style: props.style });
  if (placeholder) return placeholder;

  const { drawn, controls, total, scrolls, header, bounded } = drawGrid(theme, props, state, testID, {
    width: size.width,
    fontScale,
    fitted,
    containers,
  });
  const stickyHeader = props.stickyHeader ?? true;
  const body = state.virtualized ? (
    <VirtualBody drawn={drawn} viewport={viewportOf(bounded, size.height, header, drawn.rowHeight)} />
  ) : (
    <PlainBody drawn={drawn} sticky={stickyHeader} />
  );

  return ownWords(
    <Box
      testID={testID}
      role="grid"
      aria-label={ariaLabel}
      {...webAria({ 'aria-rowcount': state.processedRows.length + 1, 'aria-colcount': state.visibleColumns.length + controls })}
      {...webData({
        ui: 'datagrid',
        density: state.density,
        virtualRows: String(props.virtualizeRows ?? true),
        stickyHeader: String(stickyHeader),
      })}
      bg="paper"
      style={[{ overflow: 'hidden' }, props.style]}
      onLayout={onLayout}
    >
      <ScrollView testID={`${testID}-scroll`} horizontal scrollEnabled={scrolls} showsHorizontalScrollIndicator={scrolls}>
        <View style={{ width: total }}>{body}</View>
      </ScrollView>
    </Box>
  );
};

(DataGrid as InlineLevel).inlineLevel = false;
