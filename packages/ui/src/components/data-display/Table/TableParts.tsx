import { EN_US_TABLE_LABELS } from '../../../copy/en-US/table';
import { resolveLabels } from '../../../utils/resolve-labels';
import Checkbox from '@mui/material/Checkbox/index.js';
import TableBody from '@mui/material/TableBody/index.js';
import TableCell from '@mui/material/TableCell/index.js';
import TableHead from '@mui/material/TableHead/index.js';
import TableRow from '@mui/material/TableRow/index.js';
import TableSortLabel from '@mui/material/TableSortLabel/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import React, { useCallback } from 'react';

import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height.core';
import { rem } from '../../../tokens/relative';
import { rowReactKey } from '../../../utils/row-identity';

import { bodyCellProps, fixedMark, headerCellStyle, headerWidths, sectionCellStyle, sectionTitleStyle, spokenContent, VIRTUAL_ALIGN } from './TableCellLook';
import { tableRowHeight } from './Table.helpers';
import { drawnSections, nextSortDirection, ownHeader, selectAllState } from './Table.model';
import { useTableRowRenderer } from './TableParts.hooks';
import type {
  ColumnConfig,
  TableBodyProps,
  TableHeaderProps,
  TableLabels,
  TableSection,
  VirtualWindow,
} from './Table.types';

// Mirrors the visible sort indicator for assistive technology; undefined when
// the column is not sorted, which is what removes the attribute entirely.
const ariaSortFor = (
  canSort: boolean,
  isSorted: boolean,
  direction?: 'asc' | 'desc',
): 'ascending' | 'descending' | undefined => {
  if (!canSort || !isSorted) return undefined;

  return direction === 'asc' ? 'ascending' : 'descending';
};

// One header cell. Sorting is offered when the table is sortable and the column
// has not opted out; aria-sort mirrors the visible indicator.
const HeaderCell: React.FC<{
  labels: TableLabels;
  column: ColumnConfig;
  fixed: boolean;
  sortable?: boolean;
  sortConfig?: { key: string; direction: 'asc' | 'desc' };
  onSort: (columnKey: string) => void;
}> = ({ column, fixed, sortable, sortConfig, onSort, labels }) => {
  const theme = useTheme();
  const canSort = Boolean(sortable) && column.sortable !== false;
  const isSorted = sortConfig?.key === column.key;
  const own = ownHeader(column);
  const drawn = own ?? column.label;

  return (
    <TableCell
      {...fixedMark(fixed)}
      align={column.align || 'left'}
      style={{
        ...headerWidths(theme, column, fixed),
        ...headerCellStyle(theme, column, fixed),
      }}
      aria-label={own === undefined ? undefined : column.label}
      aria-sort={ariaSortFor(canSort, isSorted, sortConfig?.direction)}
    >
      {canSort ? (
        <TableSortLabel
          active={isSorted}
          direction={isSorted ? sortConfig?.direction : 'asc'}
          onClick={() => onSort(column.key)}
          data-testid="sort-indicator"
          aria-label={labels.sortBy(column.label)}
        >
          {drawn}
        </TableSortLabel>
      ) : (
        drawn
      )}
    </TableCell>
  );
};

export const EnhancedTableHeader: React.FC<TableHeaderProps> = React.memo(({
  columns,
  data,
  sortable,
  sortConfig,
  onSortChange,
  selectable,
  selectedRows = [],
  onSelectAll,
  labels: labelOverrides,
  fixed = false,
  headRef }) => {
  const labels = resolveLabels(EN_US_TABLE_LABELS, labelOverrides);
  const handleSort = useCallback(
    (columnKey: string) => {
      if (!sortable || !onSortChange) return;
      
      onSortChange(columnKey, nextSortDirection(sortConfig, columnKey));
    },
    [sortable, onSortChange, sortConfig]
  );

  const handleSelectAll = useCallback(
    (event: React.ChangeEvent<globalThis.HTMLInputElement>) => {
      if (!onSelectAll) return;
      onSelectAll(event.target.checked);
    },
    [onSelectAll]
  );

  return (
    <TableHead ref={headRef}>
      <TableRow>
        {selectable && (
          <TableCell padding="checkbox">
            <Checkbox
              {...selectAllState(selectedRows.length, data.length)}
              onChange={handleSelectAll}
              inputProps={{ 'aria-label': labels.selectAllRows }}
            />
          </TableCell>
        )}
        {columns.map((column, at) => (
          <HeaderCell
            key={column.key}
            labels={labels}
            column={column}
            fixed={fixed && at === 0}
            sortable={sortable}
            sortConfig={sortConfig}
            onSort={handleSort}
          />
        ))}
      </TableRow>
    </TableHead>
  );
});

EnhancedTableHeader.displayName = 'EnhancedTableHeader';

/** How a virtual cell's wrapper places its content along the row, per `align`. */
const JUSTIFY: Record<NonNullable<ColumnConfig['align']>, React.CSSProperties['justifyContent']> = {
  left: 'flex-start',
  center: 'center',
  right: 'flex-end',
};

/**
 * A virtual cell's content (FUT-2668). The cell has no vertical padding, and
 * this fills its content box — the pitch less the cell's bottom rule, the one
 * hairline every variant draws — so the cell's border box is exactly the pitch
 * whatever it holds. Placed by the column's `verticalAlign` (centred by
 * default) and `align`, and clipped rather than allowed to grow the row.
 */
const VirtualCellContent: React.FC<{
  rowHeight: number;
  align: NonNullable<ColumnConfig['align']>;
  verticalAlign?: ColumnConfig['verticalAlign'];
  children: React.ReactNode;
}> = ({ rowHeight, align, verticalAlign = 'middle', children }) => {
  const theme = useTheme();
  return (
    <div
      style={{
        height: `calc(${rem(theme, rowHeight)} - ${FIELD_BORDER_WIDTH}px)`,
        display: 'flex',
        alignItems: VIRTUAL_ALIGN[verticalAlign],
        justifyContent: JUSTIFY[align],
        overflow: 'hidden',
      }}
    >
      {children}
    </div>
  );
};

/** What one cell shows: the caller's `renderCell`, else the column's `render`, else the value. */
const cellContent = (
  column: ColumnConfig,
  rowData: Record<string, unknown>,
  index: number,
  renderCell: TableBodyProps['renderCell'],
): React.ReactNode => {
  const value = rowData[column.key];
  if (renderCell) return renderCell(value, column, rowData, index);
  return column.render ? column.render(value, rowData) : (value as React.ReactNode);
};

/** What makes a body cell its row's header. */
const ROW_HEADER = { component: 'th', scope: 'row' } as const;

// One data row. Split out of the memoised renderTableRow callback so the
// callback stays a short dispatch and the row markup is readable on its own.
// A virtualised row stays in the table's flow at `rowHeight`, and each of its
// cells holds its content in a `VirtualCellContent` (FUT-2668); a plain row is
// drawn as MUI draws it.
export const TableDataRow: React.FC<{
  rowData: Record<string, unknown>;
  rowKey: string | number;
  index: number;
  columns: ColumnConfig[];
  /** Whether the first column stays while the others scroll sideways. */
  fixed: boolean;
  selected: boolean;
  selectable?: boolean;
  /** Design px; 52 when unset (`tableRowHeight`). */
  rowHeight?: number;
  onRowClick?: TableBodyProps['onRowClick'];
  onRowFocus?: TableBodyProps['onRowFocus'];
  onRowBlur?: TableBodyProps['onRowBlur'];
  onSelect: (event: React.MouseEvent | React.ChangeEvent, rowKey: string | number) => void;
  /** Whether the row is one of a virtual window's. */
  virtualised: boolean;
  renderCell?: TableBodyProps['renderCell'];
  labels: TableLabels;
  testId?: string;
}> = ({
  rowData,
  rowKey,
  index,
  columns,
  fixed,
  selected,
  selectable,
  rowHeight,
  onRowClick,
  onRowFocus,
  onRowBlur,
  onSelect,
  virtualised,
  labels,
  testId,
  renderCell }) => {
  const theme = useTheme();
  const pitch = tableRowHeight(rowHeight);
  const fit = (
    align: NonNullable<ColumnConfig['align']>,
    content: React.ReactNode,
    verticalAlign?: ColumnConfig['verticalAlign'],
  ) =>
    virtualised ? (
      <VirtualCellContent rowHeight={pitch} align={align} verticalAlign={verticalAlign}>
        {content}
      </VirtualCellContent>
    ) : (
      content
    );

  return (
      <TableRow
        key={rowReactKey(rowKey)}
        data-testid={testId}
        selected={selected}
        className={selected ? 'selected' : ''}
        onClick={(event: React.MouseEvent<globalThis.HTMLTableRowElement>) => onRowClick?.(event, rowData)}
        onFocus={(event: React.FocusEvent<globalThis.HTMLTableRowElement>) => onRowFocus?.(event, rowData)}
        onBlur={(event: React.FocusEvent<globalThis.HTMLTableRowElement>) => onRowBlur?.(event, rowData)}
        style={virtualised ? { height: rem(theme, pitch) } : undefined}
      >
        {selectable && (
          <TableCell padding="checkbox">
            {fit(
              'left',
              <Checkbox
                checked={selected}
                onChange={(event) => onSelect(event, rowKey)}
                onClick={(event) => event.stopPropagation()}
                inputProps={{ 'aria-label': labels.selectRow(index + 1) }}
              />,
            )}
          </TableCell>
        )}
        {columns.map((column, at) => (
          <TableCell
            key={column.key}
            align={column.align || 'left'}
            {...bodyCellProps(theme, column, fixed && at === 0)}
            {...(column.rowHeader ? ROW_HEADER : undefined)}
          >
            {fit(
              column.align || 'left',
              spokenContent(column, rowData, cellContent(column, rowData, index, renderCell)),
              column.verticalAlign,
            )}
          </TableCell>
        ))}
      </TableRow>
  );
};

/**
 * A stand-in for the rows outside the window, `heightPx` design px tall. A bare
 * `<tr>` and `<td>` with no padding or border: none of MUI's row or cell
 * classes, so hover, striping and cell padding never reach it. Not rendered at
 * all when there is nothing to stand in for.
 */
const SpacerRow: React.FC<{ heightPx: number; colSpan: number }> = ({ heightPx, colSpan }) => {
  const theme = useTheme();
  if (heightPx <= 0) return null;
  return (
    <tr aria-hidden="true" style={{ height: rem(theme, heightPx) }}>
      <td colSpan={colSpan} style={{ padding: 0, border: 0 }} />
    </tr>
  );
};

// Only the rows in view are rendered, in the table's own flow between two
// spacer rows standing in for the rest (FUT-2668) — an absolutely positioned
// `<tr>` is blockified and leaves the column grid. Every height is design px,
// drawn through `rem`. The `<tbody>` sits directly in the `<table>`; the one
// scroll container wraps the whole table, header included (FUT-2658).
const VirtualisedBody: React.FC<{
  visibleItems: VirtualWindow;
  colSpan: number;
  renderTableRow: (rowData: Record<string, unknown>, index: number) => React.ReactNode;
}> = ({ visibleItems, colSpan, renderTableRow }) => (
  <TableBody>
    <SpacerRow heightPx={visibleItems.offsetY} colSpan={colSpan} />
    {visibleItems.items.map((rowData, index) =>
      renderTableRow(rowData, visibleItems.startIndex + index)
    )}
    <SpacerRow heightPx={visibleItems.trailingPx} colSpan={colSpan} />
  </TableBody>
);

const PlainBody: React.FC<{
  data: TableBodyProps['data'];
  renderTableRow: (rowData: Record<string, unknown>, index: number) => React.ReactNode;
}> = ({ data, renderTableRow }) => (

    <TableBody>
      {data.map((rowData, index) => renderTableRow(rowData, index))}
    </TableBody>
);

/**
 * The rows in their sections, one `<tbody>` each. The heading is a bare `<tr>`,
 * as `SpacerRow`: MUI's row class would give it the data rows' hover and stripe.
 */
const SectionedBody: React.FC<{
  sections: TableSection[];
  density: TableBodyProps['density'];
  colSpan: number;
  renderTableRow: (rowData: Record<string, unknown>, index: number) => React.ReactNode;
}> = ({ sections, density, colSpan, renderTableRow }) => {
  const theme = useTheme();
  return (
    <>
      {drawnSections(sections).map((section) => (
        <TableBody key={section.key}>
          {section.headed && (
            <tr>
              <TableCell component="th" scope="colgroup" colSpan={colSpan} style={sectionCellStyle(theme)}>
                <div style={sectionTitleStyle(theme, density)}>{section.title}</div>
              </TableCell>
            </tr>
          )}
          {section.data.map((rowData, index) => renderTableRow(rowData, section.start + index))}
        </TableBody>
      ))}
    </>
  );
};

// Enhanced Table Body Component  
export const EnhancedTableBody: React.FC<TableBodyProps> = React.memo((props) => {
  const { data, sections, virtualWindow } = props;
  const colSpan = props.columns.length + (props.selectable ? 1 : 0);
  // The row renderer takes the body's own props; its `rowHeight` stays the
  // caller's design px, and the row resolves the default where it draws it.
  const renderTableRow = useTableRowRenderer({
    ...props,
    selectedRows: props.selectedRows ?? [],
    virtualised: Boolean(virtualWindow),
  });

  if (virtualWindow) {
    return (
      <VirtualisedBody
        visibleItems={virtualWindow}
        colSpan={colSpan}
        renderTableRow={renderTableRow}
      />
    );
  }

  if (sections) {
    return <SectionedBody sections={sections} density={props.density} colSpan={colSpan} renderTableRow={renderTableRow} />;
  }

  return (
    <PlainBody data={data} renderTableRow={renderTableRow} />
  );
});

EnhancedTableBody.displayName = 'EnhancedTableBody';
