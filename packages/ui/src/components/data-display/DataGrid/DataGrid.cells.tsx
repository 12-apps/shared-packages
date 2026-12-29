/**
 * The DataGrid's cell and row renderers.
 *
 * Components rather than closures over the grid's scope: as inline `render*`
 * functions they could reach every piece of the component's state, which is how
 * the body grew past 700 lines. Each one now states exactly what it needs.
 */
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import ExpandLess from '@mui/icons-material/ExpandLess';
import ExpandMore from '@mui/icons-material/ExpandMore';
import UnfoldMore from '@mui/icons-material/UnfoldMore';
import Button from '@mui/material/Button/index.js';
import Checkbox from '@mui/material/Checkbox/index.js';
import IconButton from '@mui/material/IconButton/index.js';
import TableCell from '@mui/material/TableCell/index.js';
import TableRow from '@mui/material/TableRow/index.js';
import Typography from '@mui/material/Typography/index.js';
import { useTheme, type Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { rem } from '../../../tokens/relative';
import { belowQuery } from '../../layout/Box/box-query';

import {
  PinnedRowLabel,
  pinnedRowAccent,
  pinnedRowHoverTint,
  pinnedRowTint,
} from './DataGrid.pinned';
import { GRID_UNSORTED_ICON_OPACITY } from './DataGrid.metrics';
import { cellValue } from './DataGrid.rows';
import type { DataGridModel } from './DataGrid.model';
import type { DataGridProps, GridColumn, GridSort } from './DataGrid.types';
import type { DataGridCopy } from '../../../copy';

/** The glyph for a column's current sort state — unsorted included. */
function SortIcon({ dir }: { dir: GridSort['dir'] | undefined }): React.JSX.Element {
  if (!dir) return <UnfoldMore fontSize="small" sx={{ opacity: GRID_UNSORTED_ICON_OPACITY }} />;
  return dir === 'asc' ? <ArrowUpward fontSize="small" /> : <ArrowDownward fontSize="small" />;
}

/** `aria-sort`'s three values, which are not the same words as `SortDirection`. */
function ariaSort(dir: GridSort['dir'] | undefined): 'none' | 'ascending' | 'descending' {
  if (!dir) return 'none';
  return dir === 'asc' ? 'ascending' : 'descending';
}

/**
 * One of a column's `width`/`minWidth`/`maxWidth` as CSS. A number is design
 * px through the type scale — except 1 or less, which `sx` has always read as a
 * fraction of the table and still does; a string (`'312px'`, `'20%'`) is used as
 * given.
 */
function columnLength(theme: Theme, value: number | string | undefined): string | undefined {
  if (typeof value !== 'number') return value;
  return value <= 1 && value !== 0 ? `${value * 100}%` : rem(theme, value);
}

/** A column's size constraints, as the `sx` of its header and its cells. */
function columnBox<T extends Record<string, unknown>>(
  theme: Theme,
  column: GridColumn<T>,
): Record<string, string | undefined | { width?: string }> {
  const { widthFrom } = column;
  return {
    minWidth: columnLength(theme, column.minWidth),
    maxWidth: columnLength(theme, column.maxWidth),
    width: columnLength(theme, column.width),
    ...(widthFrom && { [belowQuery(theme, { from: widthFrom.from, container: widthFrom.container })]: { width: columnLength(theme, widthFrom.size) } }),
  };
}

export interface HeaderCellProps<T extends Record<string, unknown>> {
  column: GridColumn<T>;
  sort: GridSort | undefined;
  sortable: boolean;
  stickyHeader: boolean;
  /** The header row's height, as CSS. */
  headerHeight: string;
  onSort: (columnId: string) => void;
  copy: DataGridCopy;
}

export function HeaderCell<T extends Record<string, unknown>>({
  column,
  sort,
  sortable,
  stickyHeader,
  headerHeight,
  onSort,
  copy,
}: HeaderCellProps<T>): React.JSX.Element {
  const theme = useTheme();
  const content = column.headerCell ? column.headerCell(column) : column.header;
  return (
    <TableCell
      data-slot="header-cell"
      data-sort={sort?.dir ?? 'none'}
      sx={{
        position: stickyHeader ? 'sticky' : 'static',
        top: 0,
        zIndex: 1,
        backgroundColor: theme.palette.background.paper,
        borderBottom: `1px solid ${theme.palette.divider}`,
        height: headerHeight,
        ...columnBox(theme, column),
      }}
      role="columnheader"
      aria-sort={ariaSort(sort?.dir)}
    >
      {sortable ? (
        <Button
          onClick={() => onSort(column.id)}
          sx={{
            justifyContent: 'flex-start',
            textTransform: 'none',
            fontWeight: 500,
            color: 'inherit',
            p: 0,
            minWidth: 0,
            '&:hover': { backgroundColor: 'transparent', opacity: 0.8 },
          }}
          endIcon={<SortIcon dir={sort?.dir} />}
          aria-label={column.ariaLabel ?? copy.sortBy(String(column.header))}
        >
          {content}
        </Button>
      ) : (
        <Typography variant="subtitle2" fontWeight={500}>
          {content}
        </Typography>
      )}
    </TableCell>
  );
}

export interface DataCellProps<T extends Record<string, unknown>> {
  row: T;
  rowIndex: number;
  rowId: string | number;
  column: GridColumn<T>;
  /** The row's height, as CSS — `DataGridModel.rowHeight`. */
  rowHeight: string;
  editing: NonNullable<DataGridProps<T>['editing']>;
  model: Pick<DataGridModel<T>, 'editingCell' | 'setEditingCell'>;
  /** Rendered before the content — the pinned row's hidden label, on its first cell. */
  lead?: React.ReactNode;
}

/** The cell's own click, padding included — never while the cell is being edited (FUT-3849). */
function cellClick<T extends Record<string, unknown>>(
  column: GridColumn<T>,
  row: T,
  isEditing: boolean,
): (() => void) | undefined {
  const onCellClick = column.onCellClick;
  if (!onCellClick || isEditing) return undefined;
  return () => onCellClick(row);
}

export function DataCell<T extends Record<string, unknown>>({
  row,
  rowIndex,
  rowId,
  column,
  rowHeight,
  editing,
  model,
  lead,
}: DataCellProps<T>): React.JSX.Element {
  const theme = useTheme();
  const value = cellValue(row, column);
  const isEditing =
    model.editingCell?.rowId === rowId && model.editingCell?.colId === column.id;
  const content = column.cell
    ? column.cell({ value, row, rowIndex, col: column })
    : String(value ?? '');
  return (
    <TableCell
      data-slot="cell"
      data-col-id={column.id}
      data-editing={isEditing}
      onClick={cellClick(column, row, isEditing)}
      sx={{
        ...columnBox(theme, column),
        height: rowHeight,
        ...(column.onCellClick && { cursor: "pointer" }),
      }}
      role="gridcell"
      tabIndex={-1}
    >
      {lead}
      {isEditing && column.editor
        ? column.editor({
            value,
            row,
            onChange: () => undefined,
            commit: () => {
              editing.onEditCommit?.({ rowId, colId: column.id, value, row });
              model.setEditingCell(null);
            },
            cancel: () => model.setEditingCell(null),
          })
        : content}
    </TableCell>
  );
}

export interface GridRowProps<T extends Record<string, unknown>> {
  row: T;
  index: number;
  rowId: string | number;
  isSelected: boolean;
  isExpanded: boolean;
  /** The row `pinnedRowId` names: accent bar, faint fill, and a label for screen readers. */
  isPinned?: boolean;
  totalColumns: number;
  model: DataGridModel<T>;
  props: DataGridProps<T>;
}

/** The leading checkbox / chevron cells, which exist only for enabled features. */
function RowControls<T extends Record<string, unknown>>({
  row,
  index,
  rowId,
  isSelected,
  isExpanded,
  model,
  props,
}: GridRowProps<T>): React.JSX.Element {
  const { selection = { mode: 'none' }, expansion } = props;
  return (
    <>
      {selection.mode !== 'none' && (
        <TableCell padding="checkbox">
          <Checkbox
            checked={isSelected}
            onChange={(event) => model.onToggleRow(rowId, event.target.checked)}
            inputProps={{ 'aria-label': props.copy.selectRow(index + 1) }}
          />
        </TableCell>
      )}
      {expansion && (
        <TableCell padding="checkbox">
          {expansion.isRowExpandable?.(row) === false ? null : (
            <IconButton
              size="small"
              // Stopped so a host that opens the record on a row click does not
              // ALSO open it here: the chevron is its own control.
              onClick={(event) => {
                event.stopPropagation();
                model.onToggleExpansion(rowId);
              }}
              aria-expanded={isExpanded}
              aria-label={
                isExpanded
                  ? (expansion.collapseLabel ?? props.copy.collapseRow)
                  : (expansion.expandLabel ?? props.copy.expandRow)
              }
              data-slot="expand-toggle"
            >
              {isExpanded ? <ExpandLess /> : <ExpandMore />}
            </IconButton>
          )}
        </TableCell>
      )}
    </>
  );
}

export function GridRow<T extends Record<string, unknown>>(
  rowProps: GridRowProps<T>,
): React.JSX.Element {
  const { row, index, rowId, isSelected, isExpanded, isPinned = false, totalColumns, model, props } =
    rowProps;
  const theme = useTheme();
  const expansion = props.expansion;
  const lead = isPinned ? <PinnedRowLabel label={props.pinnedRowLabel} /> : undefined;
  return (
    <React.Fragment>
      <TableRow
        data-slot="row"
        data-selected={isSelected}
        data-expanded={isExpanded}
        data-pinned={isPinned || undefined}
        sx={{
          '&:hover': { backgroundColor: theme.palette.action.hover },
          // Selection still wins: it is the feedback for what the user is doing NOW.
          ...(isPinned && {
            backgroundColor: pinnedRowTint(theme),
            '&:hover': { backgroundColor: pinnedRowHoverTint(theme) },
            // The accent bar on the leading cell, kept when the row is selected.
            '& > td:first-of-type': { boxShadow: pinnedRowAccent(theme) },
          }),
          ...(isSelected && { backgroundColor: theme.palette.action.selected }),
          height: model.rowHeight,
        }}
        role="row"
        aria-selected={isSelected}
      >
        <RowControls {...rowProps} />
        {model.visibleColumns.map((column, columnIndex) => (
          <DataCell
            key={column.id}
            lead={columnIndex === 0 ? lead : undefined}
            row={row}
            rowIndex={index}
            rowId={rowId}
            column={column}
            rowHeight={model.rowHeight}
            editing={props.editing ?? { mode: 'none' }}
            model={model}
          />
        ))}
      </TableRow>
      {expansion && isExpanded && expansion.isRowExpandable?.(row) !== false && (
        <TableRow data-slot="row-detail">
          <TableCell colSpan={totalColumns}>{expansion.render(row, index)}</TableCell>
        </TableRow>
      )}
    </React.Fragment>
  );
}
