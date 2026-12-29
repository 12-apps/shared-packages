import MoreVertIcon from '@mui/icons-material/MoreVert';
import Box from '@mui/material/Box/index.js';
import FormControlLabel from '@mui/material/FormControlLabel/index.js';
import IconButton from '@mui/material/IconButton/index.js';
import Menu from '@mui/material/Menu/index.js';
import MenuItem from '@mui/material/MenuItem/index.js';
import Skeleton from '@mui/material/Skeleton/index.js';
import Switch from '@mui/material/Switch/index.js';
import TableBody from '@mui/material/TableBody/index.js';
import TableCell from '@mui/material/TableCell/index.js';
import TableContainer from '@mui/material/TableContainer/index.js';
import TableRow from '@mui/material/TableRow/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import React from 'react';

import type { ColumnConfig, TableDensity, TableProps, TableStripeColor } from './Table.types';
import {
  containerStyle,
  scrollerRadiusStyle,
  tableDomProps,
} from './Table.helpers';
import { fixesFirstColumn, useFixedColumnsWarning } from './Table.fixed';
import { useResolvedTable, useShownWidth, useTableSelection, useTableWindow } from './Table.hooks';
import { TABLE_SKELETON_HEIGHT, TABLE_SKELETON_ROWS } from './Table.metrics';
import { EnhancedTableBody, EnhancedTableHeader } from './TableParts';
import { bodyCellProps } from './TableCellLook';
import { EmptyRow, NoDataPlaceholder } from './TableStates';
import { StyledTable } from './TablePaper';
import { rem } from '../../../tokens/relative';
import { OnPage } from '../../../platform/on-page';
import { RAISED_POPUP } from '../../../utils/raised-paper';

// Virtual Scrolling Hook
const TableShell: React.FC<{
  innerRef: React.Ref<globalThis.HTMLTableElement>;
  variant?: string;
  stripeColor?: TableStripeColor;
  glow?: boolean;
  pulse?: boolean;
  hoverable?: boolean;
  density?: TableDensity;
  stickyHeader?: boolean;
  fixed?: boolean;
  /** The first shown column's key. */
  first?: string;
  header: React.ReactNode;
  rest: Record<string, unknown>;
  children: React.ReactNode;
}> = ({
  innerRef,
  variant,
  stripeColor,
  glow,
  pulse,
  hoverable,
  density,
  stickyHeader,
  fixed = false,
  first,
  header,
  rest,
  children }) => (
  // The loading and empty shells are not scrollers (no `containerHeight`), so
  // they get only the rounded clip `stickyHeader` moves off the `<table>`,
  // never a height (FUT-2677).
  <TableContainer ref={useShownWidth(fixed, fixed, first)} style={scrollerRadiusStyle(useTheme(), stickyHeader, variant)}>
    <StyledTable
      ref={innerRef}
      customVariant={variant}
      stripeColor={stripeColor}
      glow={glow}
      pulse={pulse}
      hoverable={hoverable}
      density={density}
      stickyHeader={stickyHeader}
      fixed={fixed}
      {...rest}
    >
      {header}
      {children}
    </StyledTable>
  </TableContainer>
);

const SKELETON_ROW_COUNT = TABLE_SKELETON_ROWS;

const LoadingSkeletonRows: React.FC<{ columns?: ColumnConfig[]; selectable?: boolean; fixed?: boolean }> = ({
  columns,
  selectable,
  fixed = false,
}) => {
  const theme = useTheme();
  return (
    <>
      {Array.from({ length: SKELETON_ROW_COUNT }, (_, index) => (
        <TableRow key={index}>
          {selectable && <TableCell padding="checkbox" />}
          {columns?.map((column, at) => (
            <TableCell key={column.key} {...bodyCellProps(theme, column, fixed && at === 0)}>
              <Skeleton height={rem(theme, TABLE_SKELETON_HEIGHT)} />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  );
};

export type TableShellProps = Omit<React.ComponentProps<typeof TableShell>, 'children'>;

type Selection = ReturnType<typeof useTableSelection>;

interface RendererProps {
  resolved: TableProps;
  selection: Selection;
  innerRef: React.Ref<globalThis.HTMLTableElement>;
  rest: Record<string, unknown>;
}

// The column-visibility control, shown only when responsive mode has actually
// hidden something on a narrow viewport.
const ColumnToggleMenu: React.FC<{
  columns: ColumnConfig[];
  hiddenColumns: number[];
  anchor: HTMLElement | null;
  setAnchor: (element: HTMLElement | null) => void;
  setHiddenColumns: (next: number[]) => void;
}> = ({ columns, hiddenColumns, anchor, setAnchor, setHiddenColumns }) => (
  <Box position="absolute" top={8} right={8}>
    <IconButton onClick={(event) => setAnchor(event.currentTarget)} size="small">
      <MoreVertIcon />
    </IconButton>
    <OnPage>
      <Menu sx={RAISED_POPUP} anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
        {columns.map((column, index) => (
          <MenuItem key={column.key}>
            <FormControlLabel
              control={
                <Switch
                  checked={!hiddenColumns.includes(index)}
                  onChange={(event) =>
                    setHiddenColumns(
                      event.target.checked
                        ? hiddenColumns.filter((i: number) => i !== index)
                        : [...hiddenColumns, index],
                    )
                  }
                  size="small"
                />
              }
              label={column.label}
            />
          </MenuItem>
        ))}
      </Menu>
    </OnPage>
  </Box>
);

// The populated table. Local because StyledTable cannot cross a module
// boundary (TS2742).
const columnsFor = (resolved: TableProps, selection: Selection): ColumnConfig[] =>
  (resolved.responsive ? selection.visibleColumns : resolved.columns) ?? [];

// The toggle only earns its place when responsive mode has actually hidden
// something on a narrow viewport.
const showsColumnToggle = (resolved: TableProps, selection: Selection): boolean =>
  Boolean(
    resolved.responsive &&
      selection.isMobile &&
      resolved.showColumnToggle &&
      selection.hiddenColumns.length > 0,
  );

// The virtual window lives here, with the one scroller whose offset drives it;
// the header's ref lets it subtract the height the `<thead>` pushes the body down.
const AdvancedTable: React.FC<RendererProps> = ({ resolved: p, selection, innerRef, rest }) => {
  const theme = useTheme();
  const finalColumns = columnsFor(p, selection);
  const showToggle = showsColumnToggle(p, selection);
  const headRef = React.useRef<globalThis.HTMLTableSectionElement>(null);
  const { virtualWindow, onScroll } = useTableWindow(p, headRef);
  const fixed = fixesFirstColumn(p.fixedColumns);
  const scroller = useShownWidth(Boolean(p.sections) || fixed, fixed, finalColumns[0]?.key);

  return (
    <Box position="relative">
      <TableContainer ref={scroller} style={containerStyle(theme, p)} onScroll={onScroll}>
        <StyledTable
          ref={innerRef}
          customVariant={p.variant}
          stripeColor={p.stripeColor}
          glow={p.glow}
          pulse={p.pulse}
          hoverable={p.hoverable}
          density={p.density}
          stickyHeader={p.stickyHeader}
          virtualised={Boolean(virtualWindow)}
          sectioned={Boolean(p.sections)}
          fixed={fixed}
          {...rest}
        >
          <EnhancedTableHeader
            columns={finalColumns}
            data={p.data ?? []}
            sortable={p.sortable}
            sortConfig={p.sortConfig}
            onSortChange={p.onSortChange}
            selectable={p.selectable}
            selectedRows={p.selectedRows}
            onSelectAll={selection.handleSelectAll}
            labels={p.labels}
            density={p.density}
            stickyHeader={p.stickyHeader}
            fixed={fixed}
            headRef={headRef}
          />
          <EnhancedTableBody
            data={p.data ?? []}
            sections={p.sections}
            rowTestId={p.rowTestId}
            columns={finalColumns}
            fixed={fixed}
            selectedRows={p.selectedRows}
            onRowClick={p.onRowClick}
            onRowFocus={p.onRowFocus}
            onRowBlur={p.onRowBlur}
            onSelectionChange={selection.handleSelectionChange}
            rowKeyExtractor={p.rowKeyExtractor}
            density={p.density}
            selectable={p.selectable}
            hoverable={p.hoverable}
            renderRow={p.renderRow}
            renderCell={p.renderCell}
            virtualWindow={virtualWindow}
            rowHeight={p.rowHeight}
            labels={p.labels}
          />
        </StyledTable>
      </TableContainer>

      {showToggle && (
        <ColumnToggleMenu
          columns={p.columns ?? []}
          hiddenColumns={selection.hiddenColumns}
          anchor={selection.columnMenuAnchor}
          setAnchor={selection.setColumnMenuAnchor}
          setHiddenColumns={selection.setHiddenColumns}
        />
      )}
    </Box>
  );
};

// The loading and empty states render the same shell as the populated table, so
// they share TableShell rather than repeating it three times.
const buildShell = ({
  resolved,
  selection,
  innerRef,
  rest,
  finalColumns }: RendererProps & { finalColumns?: ColumnConfig[] }) => ({
  innerRef,
  variant: resolved.variant,
  stripeColor: resolved.stripeColor,
  glow: resolved.glow,
  pulse: resolved.pulse,
  hoverable: resolved.hoverable,
  density: resolved.density,
  stickyHeader: resolved.stickyHeader,
  fixed: fixesFirstColumn(resolved.fixedColumns),
  first: finalColumns?.[0]?.key,
  header: resolved.columns ? (
    <EnhancedTableHeader
      columns={finalColumns ?? []}
      data={[]}
      sortable={resolved.sortable}
      sortConfig={resolved.sortConfig}
      onSortChange={resolved.onSortChange}
      selectable={resolved.selectable}
      selectedRows={resolved.selectedRows}
      onSelectAll={selection.handleSelectAll}
      labels={resolved.labels}
      density={resolved.density}
      stickyHeader={resolved.stickyHeader}
      fixed={fixesFirstColumn(resolved.fixedColumns)}
    />
  ) : null,
  rest: rest as Record<string, unknown> });

const TableLoadingState: React.FC<{
  shell: TableShellProps;
  loadingComponent?: React.ReactNode;
  columns?: ColumnConfig[];
  selectable?: boolean;
}> = ({ shell, loadingComponent, columns, selectable }) => (
  <TableShell {...shell}>
    <TableBody data-testid="table-loading">
      {loadingComponent || <LoadingSkeletonRows columns={columns} selectable={selectable} fixed={shell.fixed} />}
    </TableBody>
  </TableShell>
);

const TableEmptyState: React.FC<{
  shell: TableShellProps;
  emptyStateComponent?: React.ReactNode;
  emptyText: string;
  colSpan: number;
}> = ({ shell, emptyStateComponent, emptyText, colSpan }) => (
  <TableShell {...shell}>
    <EmptyRow colSpan={colSpan}>
      {emptyStateComponent || <NoDataPlaceholder emptyText={emptyText} />}
    </EmptyRow>
  </TableShell>
);

export const Table = React.forwardRef<globalThis.HTMLTableElement, TableProps>(
  (tableProps, ref) => {
    const resolved = useResolvedTable(tableProps);
    useFixedColumnsWarning(resolved.fixedColumns);
    const {
      columns,
      data,
      responsive,
      loading,
      loadingComponent,
      emptyStateComponent,
      emptyText,
      children,
    } = resolved;

    const selection = useTableSelection({
      columns,
      data,
      responsive,
      columnPriorities: resolved.columnPriorities,
      selectedRows: resolved.selectedRows ?? [],
      rowKeyExtractor: resolved.rowKeyExtractor,
      onSelectionChange: resolved.onSelectionChange });

    // Only MUI's and the DOM's own props reach the `<table>` (FUT-2658).
    const rest = tableDomProps(tableProps);
    const renderer: RendererProps = { resolved, selection, innerRef: ref, rest };
    const finalColumns = responsive ? selection.visibleColumns : columns;
    const shell = buildShell({ ...renderer, finalColumns });

    if (loading) {
      return (
        <TableLoadingState
          shell={shell}
          loadingComponent={loadingComponent}
          columns={columns}
          selectable={resolved.selectable}
        />
      );
    }

    if (data && data.length === 0) {
      return (
        <TableEmptyState
          shell={shell}
          emptyStateComponent={emptyStateComponent}
          emptyText={emptyText}
          colSpan={finalColumns?.length || 1}
        />
      );
    }

    if (columns && data) return <AdvancedTable {...renderer} />;

    // Basic table (backward compatibility)
    return (
      <StyledTable
        ref={ref}
        customVariant={resolved.variant}
        stripeColor={resolved.stripeColor}
        glow={resolved.glow}
        pulse={resolved.pulse}
        hoverable={resolved.hoverable}
        density={resolved.density}
        stickyHeader={resolved.stickyHeader}
        {...rest}
      >
        {children}
      </StyledTable>
    );
  },
);

Table.displayName = 'Table';