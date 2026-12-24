/**
 * The DataGrid's `<thead>` and `<tbody>`.
 *
 * Split from the shell so each stays inside the size budget and so the
 * virtualization spacers — which are pure layout, not data — sit next to the
 * rows they pad rather than in the middle of the component that owns the paper.
 */
import Checkbox from '@mui/material/Checkbox/index.js';
import TableBody from '@mui/material/TableBody/index.js';
import TableCell from '@mui/material/TableCell/index.js';
import TableHead from '@mui/material/TableHead/index.js';
import TableRow from '@mui/material/TableRow/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import type React from 'react';

import { rem } from '../../../tokens/relative';
import { rowReactKey } from '../../../utils/row-identity';

import { GridRow, HeaderCell } from './DataGrid.cells';
import { GRID_HEADER_HEIGHT } from './DataGrid.metrics';
import type { DataGridModel } from './DataGrid.model';
import { rowIdOf as neutralRowIdOf } from './DataGrid.state';
import type { DataGridProps } from './DataGrid.types';

export interface GridSectionProps<T extends Record<string, unknown>> {
  model: DataGridModel<T>;
  props: DataGridProps<T>;
  totalColumns: number;
}

/** The leading header cells for the selection / expansion columns. */
function HeaderControls<T extends Record<string, unknown>>({
  model,
  props,
}: GridSectionProps<T>): React.JSX.Element {
  const theme = useTheme();
  const { selection = { mode: 'none' }, expansion, stickyHeader = true } = props;
  const sticky = {
    position: stickyHeader ? ('sticky' as const) : ('static' as const),
    top: 0,
    zIndex: 1,
    backgroundColor: theme.palette.background.paper,
  };
  const total = model.processedRows.length;
  const picked = model.selectedRowIds.length;
  return (
    <>
      {selection.mode !== 'none' && (
        <TableCell padding="checkbox" sx={sticky}>
          {selection.mode === 'multi' && (
            <Checkbox
              indeterminate={picked > 0 && picked < total}
              checked={total > 0 && picked === total}
              onChange={(event) =>
                model.setSelectedRowIds(
                  event.target.checked
                    ? model.processedRows.map((row, index) => rowIdOf(props, row, index))
                    : [],
                )
              }
              inputProps={{ 'aria-label': props.copy.selectAllRows }}
            />
          )}
        </TableCell>
      )}
      {expansion && <TableCell padding="checkbox" sx={sticky} />}
    </>
  );
}

/** The caller's `getRowId`, or the row's own `id`, or `\u0000row-<n>` held by the row object (see `rowIdOf` in DataGrid.state). */
export function rowIdOf<T extends Record<string, unknown>>(
  props: DataGridProps<T>,
  row: T,
  index: number,
): string | number {
  return neutralRowIdOf(row, index, props.getRowId);
}

export function GridHeader<T extends Record<string, unknown>>(
  section: GridSectionProps<T>,
): React.JSX.Element {
  const { model, props } = section;
  const theme = useTheme();
  const { sorting = {}, stickyHeader = true } = props;
  // 56 design px unless the caller says, drawn through the type scale.
  const headerHeight = rem(theme, props.headerHeight ?? GRID_HEADER_HEIGHT);
  const sortable = sorting.mode === 'client' || sorting.mode === 'server';
  return (
    <TableHead data-slot="header">
      <TableRow data-slot="header-row" role="row">
        <HeaderControls {...section} />
        {model.visibleColumns.map((column) => (
          <HeaderCell
            key={column.id}
            column={column}
            sort={model.sortBy.find((entry) => entry.id === column.id)}
            sortable={column.enableSort !== false && sortable}
            stickyHeader={stickyHeader}
            headerHeight={headerHeight}
            onSort={model.onSort}
            copy={props.copy}
          />
        ))}
      </TableRow>
    </TableHead>
  );
}

/**
 * An invisible row standing in for `rows` rows the window is not rendering —
 * that many times the row's own CSS height, so the spacer and the rows it
 * replaces are the same length by construction.
 */
function Spacer({
  rows,
  rowHeight,
  colSpan,
}: {
  rows: number;
  rowHeight: string;
  colSpan: number;
}): React.JSX.Element | null {
  if (rows <= 0) return null;
  return (
    <TableRow>
      <TableCell
        colSpan={colSpan}
        sx={{ height: `calc(${rows} * ${rowHeight})`, border: 'none', p: 0 }}
      />
    </TableRow>
  );
}

export function GridBody<T extends Record<string, unknown>>(
  section: GridSectionProps<T>,
): React.JSX.Element {
  const { model, props, totalColumns } = section;
  const { start, end } = model.visibleRange;
  const trailing = model.virtualized ? model.processedRows.length - end : 0;
  return (
    <TableBody data-slot="body">
      {model.virtualized ? (
        <Spacer rows={start} rowHeight={model.rowHeight} colSpan={totalColumns} />
      ) : null}
      {model.visibleRows.map((row, offset) => {
        const index = model.virtualized ? start + offset : offset;
        const rowId = rowIdOf(props, row, index);
        return (
          <GridRow
            key={rowReactKey(rowId)}
            row={row}
            index={index}
            rowId={rowId}
            isSelected={model.selectedRowIdsSet.has(rowId)}
            isExpanded={model.expandedRowIdsSet.has(rowId)}
            isPinned={model.isPinnedRow(row)}
            totalColumns={totalColumns}
            model={model}
            props={props}
          />
        );
      })}
      {model.virtualized ? (
        <Spacer rows={trailing} rowHeight={model.rowHeight} colSpan={totalColumns} />
      ) : null}
    </TableBody>
  );
}
