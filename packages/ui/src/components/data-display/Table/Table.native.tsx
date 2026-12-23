import React, { useCallback, useState } from 'react';
import { ScrollView, View, type DimensionValue, type LayoutChangeEvent } from 'react-native';

import { EN_US_UI_LABELS } from '../../../en-US.labels';
import type { InlineLevel } from '../../../platform/inline-level';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { resolveLabels } from '../../../utils/resolve-labels';

import { stripeInk, TABLE_VARIANT_INK } from './Table.ink';
import { layoutColumns } from './Table.layout';
import { TABLE_CHECKBOX_COLUMN_WIDTH } from './Table.metrics';
import { allRowKeys, rowKeyOf, toggleSelection } from './Table.model';
import type { ColumnConfig, TableDensity, TableLabels, TableProps } from './Table.types.native';
import { BodyRow, callerContent, HeaderRow } from './TableParts.native';
import { ColumnMenu, useResponsiveColumns } from './TableColumns.native';
import { EmptyState, LoadingRows } from './TableStates.native';
import { TableSurface } from './TableSurface.native';
import { VirtualRows } from './TableVirtual.native';
import { tableRowHeight, TABLE_VIRTUAL_HEIGHT, virtualHeight } from './Table.virtual';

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
  stripe?: ReturnType<typeof stripeInk>;
  /** A virtual row's fixed height in dp. */
  rowHeight?: number;
}

/** The table's measured width and the column layout it gives. */
const useColumnLayout = (columns: ColumnConfig[], selectable: boolean, factor: number) => {
  const [available, setAvailable] = useState(0);
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    setAvailable(event.nativeEvent.layout.width);
  }, []);
  const leading = selectable ? TABLE_CHECKBOX_COLUMN_WIDTH * factor : 0;
  return { onLayout, leading, ...layoutColumns(columns, available, factor, leading) };
};

/** One body row: the caller's `renderRow`, else a `BodyRow`. */
const rowAt = (props: TableProps, drawn: Drawn, rowData: Record<string, unknown>, index: number): React.ReactNode => {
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
      stripe={index % 2 === 1 ? drawn.stripe : undefined}
      height={drawn.rowHeight}
      testID={`${drawn.testID}-row-${index}`}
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

/** The body rows, or the loading or empty state in their place. */
const TableRows: React.FC<{ props: TableProps; drawn: Drawn }> = ({ props, drawn }) =>
  rowsState(props, drawn) ??
  (props.data ?? []).map((rowData, index) => (
    <React.Fragment key={rowKeyOf(rowData, index, props.rowKeyExtractor)}>{rowAt(props, drawn, rowData, index)}</React.Fragment>
  ));

/** The header and rows: a plain column, or with `containerHeight` a scroller whose header can stay put. */
const TableGrid: React.FC<{
  total: number;
  height: DimensionValue | undefined;
  sticky: boolean;
  testID: string;
  header: React.ReactNode;
  children: React.ReactNode;
}> = ({ total, height, sticky, testID, header, children }) =>
  height === undefined ? (
    <View style={{ width: total }}>
      {header}
      {children}
    </View>
  ) : (
    <ScrollView
      testID={`${testID}-rows`}
      style={{ width: total, height }}
      stickyHeaderIndices={sticky ? [0] : undefined}
    >
      {header}
      <View>{children}</View>
    </ScrollView>
  );

/** The scroller's height: `containerHeight`, else 400 with `virtualScrolling`; 0 counts as unset, as on the web. */
const boxHeight = (props: TableProps): number | string | undefined =>
  props.containerHeight || (props.virtualScrolling ? TABLE_VIRTUAL_HEIGHT : undefined);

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
export const Table: React.FC<TableProps> = props => {
  const { density = 'normal', selectable = false, columns = [], variant = 'default' } = props;
  const testID = props.testID ?? props['data-testid'] ?? 'table';
  const theme = useUiTheme();
  const factor = theme.density.factor;
  const labels = resolveLabels(EN_US_UI_LABELS.table, props.labels);
  const responsive = useResponsiveColumns(columns, props.responsive === true, props.columnPriorities);
  const { onLayout, leading, widths, total, scrolls } = useColumnLayout(responsive.visibleColumns, selectable, factor);
  const windowHeight = virtualHeight(props);
  const pitch = tableRowHeight(props.rowHeight) * factor;
  const drawn: Drawn = {
    theme,
    labels,
    density,
    columns: responsive.visibleColumns,
    widths,
    leading,
    testID,
    stripe: variant === 'striped' ? stripeInk(props.stripeColor ?? 'neutral') : undefined,
    rowHeight: windowHeight === undefined ? undefined : pitch,
  };
  const { data = [], selectedRows = [], onSelectionChange, rowKeyExtractor } = props;
  const ink = TABLE_VARIANT_INK[variant];

  const onSelectAll = useCallback(
    (selected: boolean) => onSelectionChange?.(selected ? allRowKeys(data, rowKeyExtractor) : []),
    [data, onSelectionChange, rowKeyExtractor],
  );

  const header = (
    <HeaderRow
      {...drawn}
      ink={ink}
      sortable={props.sortable === true}
      sortConfig={props.sortConfig}
      onSortChange={props.onSortChange}
      selectable={selectable}
      selectedCount={selectedRows.length}
      rowCount={data.length}
      onSelectAll={onSelectAll}
      testID={`${testID}-header`}
    />
  );
  const state = rowsState(props, drawn);
  const body =
    windowHeight !== undefined && state === undefined ? (
      <VirtualRows
        props={props}
        height={windowHeight * factor}
        pitch={pitch}
        width={total}
        testID={testID}
        header={header}
        renderAt={(rowData, index) => rowAt(props, drawn, rowData, index)}
      />
    ) : (
      <TableGrid
        total={total}
        height={scrollerHeight(boxHeight(props), factor)}
        sticky={props.stickyHeader === true}
        testID={testID}
        header={header}
      >
        <TableRows props={props} drawn={drawn} />
      </TableGrid>
    );
  const showToggle =
    props.responsive === true && responsive.mobile && props.showColumnToggle !== false && responsive.hidden.length > 0;

  return (
    <View testID={testID} style={props.style} onLayout={onLayout}>
      <TableSurface ink={ink} glow={props.glow === true} pulse={props.pulse === true} testID={testID}>
        <ScrollView testID={`${testID}-scroll`} horizontal scrollEnabled={scrolls} showsHorizontalScrollIndicator={scrolls}>
          {body}
        </ScrollView>
        {showToggle && (
          <ColumnMenu columns={columns} hidden={responsive.hidden} onChange={responsive.setHidden} labels={labels} testID={testID} />
        )}
      </TableSurface>
    </View>
  );
};

(Table as InlineLevel).inlineLevel = false;
