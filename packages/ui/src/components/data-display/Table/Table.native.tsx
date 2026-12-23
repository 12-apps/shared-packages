import React, { useCallback, useState } from 'react';
import { ScrollView, View, type DimensionValue, type LayoutChangeEvent } from 'react-native';

import { EN_US_UI_LABELS } from '../../../en-US.labels';
import type { InlineLevel } from '../../../platform/inline-level';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { resolveLabels } from '../../../utils/resolve-labels';

import { layoutColumns } from './Table.layout';
import { TABLE_CHECKBOX_COLUMN_WIDTH } from './Table.metrics';
import { allRowKeys, rowKeyOf, toggleSelection } from './Table.model';
import type { ColumnConfig, TableDensity, TableLabels, TableProps } from './Table.types.native';
import { BodyRow, callerContent, HeaderRow } from './TableParts.native';
import { EmptyState, LoadingRows } from './TableStates.native';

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

/** The body rows, or the loading or empty state in their place. */
const TableRows: React.FC<{ props: TableProps; drawn: Drawn }> = ({ props, drawn }) => {
  const { data = [], selectedRows = [], rowKeyExtractor, onSelectionChange, renderRow } = props;
  if (props.loading) {
    // As the web: any falsy node falls back to the default state.
    return props.loadingComponent ? callerContent(props.loadingComponent, drawn.theme, drawn.density) : <LoadingRows {...drawn} />;
  }
  if (data.length === 0) {
    if (props.emptyStateComponent) return callerContent(props.emptyStateComponent, drawn.theme, drawn.density);
    return <EmptyState theme={drawn.theme} emptyText={props.emptyText} testID={drawn.testID} />;
  }
  return data.map((rowData, index) => {
    const key = rowKeyOf(rowData, index, rowKeyExtractor);
    const selected = selectedRows.includes(key);
    if (renderRow) {
      return <React.Fragment key={key}>{callerContent(renderRow(rowData, index, selected), drawn.theme, drawn.density)}</React.Fragment>;
    }
    return (
      <BodyRow
        key={key}
        {...drawn}
        rowData={rowData}
        index={index}
        selectable={props.selectable === true}
        selected={selected}
        onSelect={next => onSelectionChange?.(toggleSelection(selectedRows, key, next))}
        onRowClick={props.onRowClick}
        renderCell={props.renderCell}
        testID={`${drawn.testID}-row-${index}`}
      />
    );
  });
};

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

/**
 * The native `Table` (FUT-7903, part A): a header, rows, sorting, row
 * selection, and the loading and empty states, on react-native views.
 *
 * Native has no `<table>`, so the columns are laid out here: the view measures
 * its width, `layoutColumns` gives each column one width, and the header and
 * every row draw their cells at it, so they line up. A table wider than the
 * screen scrolls sideways; with `containerHeight` the rows scroll under the
 * header, which stays put when `stickyHeader` is set.
 */
export const Table: React.FC<TableProps> = props => {
  const { density = 'normal', selectable = false, columns = [], testID = 'table' } = props;
  const theme = useUiTheme();
  const labels = resolveLabels(EN_US_UI_LABELS.table, props.labels);
  const { onLayout, leading, widths, total, scrolls } = useColumnLayout(columns, selectable, theme.density.factor);
  const drawn: Drawn = { theme, labels, density, columns, widths, leading, testID };
  const { data = [], selectedRows = [], onSelectionChange, rowKeyExtractor } = props;

  const onSelectAll = useCallback(
    (selected: boolean) => onSelectionChange?.(selected ? allRowKeys(data, rowKeyExtractor) : []),
    [data, onSelectionChange, rowKeyExtractor],
  );

  const header = (
    <HeaderRow
      {...drawn}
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

  return (
    <View testID={testID} style={props.style} onLayout={onLayout}>
      <ScrollView testID={`${testID}-scroll`} horizontal scrollEnabled={scrolls} showsHorizontalScrollIndicator={scrolls}>
        <TableGrid
          total={total}
          height={scrollerHeight(props.containerHeight, theme.density.factor)}
          sticky={props.stickyHeader === true}
          testID={testID}
          header={header}
        >
          <TableRows props={props} drawn={drawn} />
        </TableGrid>
      </ScrollView>
    </View>
  );
};

(Table as InlineLevel).inlineLevel = false;
