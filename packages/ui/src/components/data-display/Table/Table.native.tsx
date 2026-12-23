import React, { useCallback, useState } from 'react';
import { ScrollView, View, type DimensionValue, type LayoutChangeEvent } from 'react-native';

import { EN_US_UI_LABELS } from '../../../en-US.labels';
import type { InlineLevel } from '../../../platform/inline-level';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { resolveLabels } from '../../../utils/resolve-labels';

import { layoutColumns } from './Table.layout';
import { TABLE_CHECKBOX_COLUMN_WIDTH } from './Table.metrics';
import { allRowKeys, rowKeyOf, toggleSelection } from './Table.model';
import type { TableProps } from './Table.types.native';
import { BodyRow, HeaderRow } from './TableParts.native';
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
export const Table: React.FC<TableProps> = ({
  labels: labelOverrides,
  emptyText,
  loading = false,
  density = 'normal',
  stickyHeader = false,
  selectable = false,
  selectedRows = [],
  onSelectionChange,
  rowKeyExtractor,
  sortable = false,
  sortConfig,
  onSortChange,
  columns = [],
  data = [],
  containerHeight,
  loadingComponent,
  emptyStateComponent,
  renderRow,
  renderCell,
  onRowClick,
  style,
  testID = 'table',
}) => {
  const theme = useUiTheme();
  const labels = resolveLabels(EN_US_UI_LABELS.table, labelOverrides);
  const [available, setAvailable] = useState(0);
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    setAvailable(event.nativeEvent.layout.width);
  }, []);

  const factor = theme.density.factor;
  const leading = selectable ? TABLE_CHECKBOX_COLUMN_WIDTH * factor : 0;
  const layout = layoutColumns(columns, available, factor, leading);

  const onSelectAll = useCallback(
    (selected: boolean) => onSelectionChange?.(selected ? allRowKeys(data, rowKeyExtractor) : []),
    [data, onSelectionChange, rowKeyExtractor],
  );

  const header = (
    <HeaderRow
      theme={theme}
      columns={columns}
      widths={layout.widths}
      leading={leading}
      density={density}
      labels={labels}
      sortable={sortable}
      sortConfig={sortConfig}
      onSortChange={onSortChange}
      selectable={selectable}
      selectedCount={selectedRows.length}
      rowCount={data.length}
      onSelectAll={onSelectAll}
      testID={`${testID}-header`}
    />
  );

  let body: React.ReactNode;
  if (loading) {
    body = loadingComponent ?? (
      <LoadingRows theme={theme} widths={layout.widths} leading={leading} density={density} testID={testID} />
    );
  } else if (data.length === 0) {
    body = emptyStateComponent ?? <EmptyState theme={theme} emptyText={emptyText} testID={testID} />;
  } else {
    body = data.map((rowData, index) => {
      const key = rowKeyOf(rowData, index, rowKeyExtractor);
      const selected = selectedRows.includes(key);
      if (renderRow) return <React.Fragment key={key}>{renderRow(rowData, index, selected)}</React.Fragment>;
      return (
        <BodyRow
          key={key}
          theme={theme}
          rowData={rowData}
          index={index}
          columns={columns}
          widths={layout.widths}
          leading={leading}
          density={density}
          labels={labels}
          selectable={selectable}
          selected={selected}
          onSelect={next => onSelectionChange?.(toggleSelection(selectedRows, key, next))}
          onRowClick={onRowClick}
          renderCell={renderCell}
          testID={`${testID}-row-${index}`}
        />
      );
    });
  }

  const height = scrollerHeight(containerHeight, factor);
  const grid =
    height === undefined ? (
      <View style={{ width: layout.total }}>
        {header}
        {body}
      </View>
    ) : (
      <ScrollView
        testID={`${testID}-rows`}
        style={{ width: layout.total, height }}
        stickyHeaderIndices={stickyHeader ? [0] : undefined}
      >
        {header}
        <View>{body}</View>
      </ScrollView>
    );

  return (
    <View testID={testID} style={style} onLayout={onLayout}>
      <ScrollView
        testID={`${testID}-scroll`}
        horizontal
        scrollEnabled={layout.scrolls}
        showsHorizontalScrollIndicator={layout.scrolls}
      >
        {grid}
      </ScrollView>
    </View>
  );
};

(Table as InlineLevel).inlineLevel = false;
