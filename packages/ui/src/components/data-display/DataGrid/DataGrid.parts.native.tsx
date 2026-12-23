/**
 * The native grid's header and rows. Native has no `<table>`, so every cell is
 * drawn at its column's one width (`layoutGridColumns`), and the header and the
 * rows line up. Bare text goes in a `Text` (React Native throws on a loose
 * string in a View), through the native Table's own `callerContent`.
 */
import React from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';

import { Icon } from '../../../icons/Icon.native';
import UnfoldMore from '../../../icons/glyphs/UnfoldMore';
import { webAria } from '../../../platform/aria';
import { plainText } from '../../../platform/text-children';
import { webData } from '../../../platform/web-data';
import type { UiTheme } from '../../../tokens/theme';
import { Checkbox } from '../../form/Checkbox/Checkbox.native';
import { Box } from '../../layout/Box/Box.native';
import { Text } from '../../typography/Text/Text.native';
import type { TableDensity } from '../Table/Table.base';
import { TABLE_INK } from '../Table/Table.ink';
import { TABLE_DENSITY_METRICS } from '../Table/Table.metrics';
import { callerContent, cellTextStyle } from '../Table/TableParts.native';

import {
  GRID_CELL_PADDING,
  GRID_HEADER_GAP,
  GRID_HEADER_HEIGHT,
  GRID_UNSORTED_ICON_OPACITY,
} from './DataGrid.metrics';
import { PinnedAccent, PinnedLabel, pinnedRowWash } from './DataGrid.pinned.native';
import { cellValue } from './DataGrid.rows';
import { rowIdOf, type GridState } from './DataGrid.state';
import type { DataGridProps, GridColumn, GridDensity, GridSort } from './DataGrid.types.native';

const dp = (theme: UiTheme, design: number): number => design * theme.density.factor;

/** The native Table's type scale a grid density draws its text at. */
export const GRID_TYPE_DENSITY: Record<GridDensity, TableDensity> = {
  compact: 'compact',
  comfortable: 'normal',
  spacious: 'comfortable',
};

/** What every part of one grid draws with. */
export interface GridDrawn<T extends Record<string, unknown>> {
  theme: UiTheme;
  props: DataGridProps<T>;
  state: GridState<T>;
  widths: number[];
  /** One control column's width (checkbox, expand toggle), in dp. */
  control: number;
  type: TableDensity;
  testID: string;
  /** A body row's height in dp: its least on a plain body, its exact pitch on a virtual one. */
  rowHeight: number;
  /** Set on a virtual body, where every row is exactly `rowHeight` tall. */
  fixed: boolean;
}

/** One cell's box: its column's width and the grid's cell padding. */
const cellBox = (theme: UiTheme, width: number): ViewStyle => ({
  width,
  paddingVertical: dp(theme, GRID_CELL_PADDING[0]),
  paddingHorizontal: dp(theme, GRID_CELL_PADDING[1]),
  flexDirection: 'row',
  alignItems: 'center',
  gap: dp(theme, GRID_HEADER_GAP),
});

/** The checkbox or chevron column: the same width in the header and in every row. */
const ControlCell: React.FC<{ width: number; children?: React.ReactNode }> = ({ width, children }) => (
  <View role="cell" style={{ width, alignItems: 'center', justifyContent: 'center' }}>
    {children}
  </View>
);

/** `aria-sort`'s three values, which are not the same words as `SortDirection`. */
const ariaSort = (dir: GridSort['dir'] | undefined): 'none' | 'ascending' | 'descending' => {
  if (!dir) return 'none';
  return dir === 'asc' ? 'ascending' : 'descending';
};

/** The glyph for a column's sort state; unsorted is drawn quiet. */
const SortIcon: React.FC<{ dir: GridSort['dir'] | undefined; testID: string }> = ({ dir, testID }) => {
  if (!dir) {
    return (
      <Box opacity={GRID_UNSORTED_ICON_OPACITY}>
        <Icon glyph={UnfoldMore} size="sm" testID={`${testID}-sort-none`} />
      </Box>
    );
  }
  return (
    <Icon
      name={dir === 'asc' ? 'ArrowUpward' : 'ArrowDownward'}
      size="sm"
      color={TABLE_INK.sortIcon}
      testID={`${testID}-sort-${dir}`}
    />
  );
};

/** A header label or a caller's `headerCell`, text in a Text. */
const headerContent = <T extends Record<string, unknown>>(drawn: GridDrawn<T>, column: GridColumn<T>) => {
  const content = column.headerCell ? column.headerCell(column) : column.header;
  const text = plainText(content);
  if (text === null) return callerContent(content, drawn.theme, drawn.type);
  return (
    <Text weight="medium" color={TABLE_INK.headerText} size={TABLE_DENSITY_METRICS[drawn.type].fontSize}>
      {text}
    </Text>
  );
};

const HeaderCell = <T extends Record<string, unknown>>({
  drawn,
  column,
  width,
  sortable,
}: {
  drawn: GridDrawn<T>;
  column: GridColumn<T>;
  width: number;
  sortable: boolean;
}): React.JSX.Element => {
  const { theme, state, props } = drawn;
  const dir = state.sortBy.find(entry => entry.id === column.id)?.dir;
  const testID = `${drawn.testID}-header-${column.id}`;
  return (
    <View
      testID={testID}
      role="columnheader"
      {...webAria({ 'aria-sort': ariaSort(dir) })}
      {...webData({ slot: 'header-cell', sort: dir ?? 'none' })}
      style={cellBox(theme, width)}
    >
      {sortable ? (
        <Pressable
          testID={`${testID}-sort`}
          role="button"
          aria-label={column.ariaLabel ?? props.copy.sortBy(String(column.header))}
          onPress={() => state.onSort(column.id)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: dp(theme, GRID_HEADER_GAP) }}
        >
          {headerContent(drawn, column)}
          <SortIcon dir={dir} testID={testID} />
        </Pressable>
      ) : (
        headerContent(drawn, column)
      )}
    </View>
  );
};

/** The header's leading cells: select-all on a multi grid, and the chevron column's blank. */
const HeaderControls = <T extends Record<string, unknown>>({ drawn }: { drawn: GridDrawn<T> }) => {
  const { props, state, control } = drawn;
  const mode = props.selection?.mode ?? 'none';
  const total = state.processedRows.length;
  const picked = state.selectedRowIds.length;
  return (
    <>
      {mode !== 'none' && (
        <ControlCell width={control}>
          {mode === 'multi' && (
            <Checkbox
              checked={total > 0 && picked === total}
              indeterminate={picked > 0 && picked < total}
              aria-label={props.copy.selectAllRows}
              testID={`${drawn.testID}-select-all`}
              onChange={(_event, checked) =>
                state.setSelectedRowIds(
                  checked ? state.processedRows.map((row, index) => rowIdOf(row, index, props.getRowId)) : [],
                )
              }
            />
          )}
        </ControlCell>
      )}
      {props.expansion && <ControlCell width={control} />}
    </>
  );
};

/** The header row: one cell per visible column, at the body's widths. */
export const GridHeaderRow = <T extends Record<string, unknown>>({ drawn }: { drawn: GridDrawn<T> }) => {
  const { theme, props, state, widths } = drawn;
  const mode = props.sorting?.mode;
  const sortable = mode === 'client' || mode === 'server';
  return (
    <Box
      testID={`${drawn.testID}-header`}
      role="row"
      {...webData({ slot: 'header' })}
      direction="row"
      bg="paper"
      bordered="bottom"
      borderColor={TABLE_INK.rule}
      style={{ minHeight: dp(theme, props.headerHeight ?? GRID_HEADER_HEIGHT) }}
    >
      <HeaderControls drawn={drawn} />
      {state.visibleColumns.map((column, at) => (
        <HeaderCell
          key={column.id}
          drawn={drawn}
          column={column}
          width={widths[at] ?? 0}
          sortable={sortable && column.enableSort !== false}
        />
      ))}
    </Box>
  );
};

/** How many lines of a cell's text fit a fixed row, inside the cell's padding and the row's rule; at least one. */
export const gridCellLines = (theme: UiTheme, type: TableDensity, height: number): number => {
  const style = cellTextStyle(theme, type);
  const fontSize = style.fontSize ?? dp(theme, TABLE_DENSITY_METRICS[type].fontSize);
  const lineHeight = typeof style.lineHeight === 'number' ? style.lineHeight : fontSize * 1.5;
  const room = height - 2 * dp(theme, GRID_CELL_PADDING[0]) - 1;
  return Math.max(1, Math.floor(room / lineHeight));
};

/**
 * Whether a cell's text may be clamped to the lines a fixed row fits. A number,
 * an amount, or a number or currency column never is: cutting one would show a
 * different value, so it stays whole and wraps instead.
 */
const cellClamps = <T,>(column: GridColumn<T>, value: unknown): boolean =>
  typeof value !== 'number' && column.type !== 'number' && column.type !== 'currency';

/** A body cell's content: the column's `cell`, else the value as text. */
const cellContent = <T extends Record<string, unknown>>(
  drawn: GridDrawn<T>,
  column: GridColumn<T>,
  row: T,
  index: number,
): React.ReactNode => {
  const value = cellValue(row, column);
  const content = column.cell ? column.cell({ value, row, rowIndex: index, col: column }) : String(value ?? '');
  const text = plainText(content);
  if (text === null) return callerContent(content, drawn.theme, drawn.type);
  const lines = drawn.fixed && cellClamps(column, value) ? gridCellLines(drawn.theme, drawn.type, drawn.rowHeight) : undefined;
  return (
    <Text size={TABLE_DENSITY_METRICS[drawn.type].fontSize} lines={lines}>
      {text}
    </Text>
  );
};

const DataCell = <T extends Record<string, unknown>>({
  drawn,
  column,
  width,
  row,
  index,
  lead,
}: {
  drawn: GridDrawn<T>;
  column: GridColumn<T>;
  width: number;
  row: T;
  index: number;
  lead?: React.ReactNode;
}): React.JSX.Element => {
  const testID = `${drawn.testID}-cell-${index}-${column.id}`;
  const inner = (
    <>
      {lead}
      {cellContent(drawn, column, row, index)}
    </>
  );
  const shared = {
    testID,
    // The web's `gridcell`: React Native's own roles stop at `cell`.
    role: 'gridcell',
    tabIndex: -1 as const,
    ...webData({ slot: 'cell', colId: column.id }),
  };
  const onCellClick = column.onCellClick;
  if (!onCellClick) {
    return (
      <View {...shared} role={shared.role as 'cell'} style={cellBox(drawn.theme, width)}>
        {inner}
      </View>
    );
  }
  return (
    <Pressable {...shared} role={shared.role as 'cell'} onPress={() => onCellClick(row)} style={cellBox(drawn.theme, width)}>
      {inner}
    </Pressable>
  );
};

/** The leading checkbox and chevron cells, which exist only for the features turned on. */
const RowControls = <T extends Record<string, unknown>>({
  drawn,
  row,
  index,
  rowId,
  selected,
  expanded,
}: {
  drawn: GridDrawn<T>;
  row: T;
  index: number;
  rowId: string | number;
  selected: boolean;
  expanded: boolean;
}) => {
  const { props, state, control } = drawn;
  const { selection = { mode: 'none' }, expansion } = props;
  const testID = `${drawn.testID}-row-${index}`;
  return (
    <>
      {selection.mode !== 'none' && (
        <ControlCell width={control}>
          <Checkbox
            checked={selected}
            aria-label={props.copy.selectRow(index + 1)}
            testID={`${testID}-select`}
            onChange={(_event, checked) => state.onToggleRow(rowId, checked)}
          />
        </ControlCell>
      )}
      {expansion && (
        <ControlCell width={control}>
          {expansion.isRowExpandable?.(row) === false ? null : (
            <Pressable
              testID={`${testID}-expand`}
              role="button"
              aria-expanded={expanded}
              aria-label={
                expanded
                  ? (expansion.collapseLabel ?? props.copy.collapseRow)
                  : (expansion.expandLabel ?? props.copy.expandRow)
              }
              {...webData({ slot: 'expand-toggle' })}
              onPress={() => state.onToggleExpansion(rowId)}
            >
              <Icon name={expanded ? 'ExpandLess' : 'ExpandMore'} size="md" />
            </Pressable>
          )}
        </ControlCell>
      )}
    </>
  );
};

/** A body row, and its detail below it when it is expanded. */
export const GridBodyRow = <T extends Record<string, unknown>>({
  drawn,
  row,
  index,
}: {
  drawn: GridDrawn<T>;
  row: T;
  index: number;
}): React.JSX.Element => {
  const { theme, props, state, widths } = drawn;
  const rowId = rowIdOf(row, index, props.getRowId);
  const selected = state.selectedRowIdsSet.has(rowId);
  const expanded = state.expandedRowIdsSet.has(rowId);
  const pinned = state.isPinnedRow(row);
  const testID = `${drawn.testID}-row-${index}`;
  // Selection still wins: it is the feedback for what the user is doing now.
  const wash = pinned && !selected ? pinnedRowWash(theme) : undefined;
  const expansion = props.expansion;
  return (
    <>
      <Box
        testID={testID}
        role="row"
        aria-selected={selected}
        {...webData({
          slot: 'row',
          selected: String(selected),
          expanded: String(expanded),
          ...(pinned ? { pinned: 'true' } : {}),
        })}
        direction="row"
        bg={selected ? TABLE_INK.selectedRowBg : TABLE_INK.rowBg}
        tint={wash}
        bordered="bottom"
        borderColor={TABLE_INK.rule}
        style={drawn.fixed ? { height: drawn.rowHeight, overflow: 'hidden' } : { minHeight: drawn.rowHeight }}
      >
        <RowControls drawn={drawn} row={row} index={index} rowId={rowId} selected={selected} expanded={expanded} />
        {state.visibleColumns.map((column, at) => (
          <DataCell
            key={column.id}
            drawn={drawn}
            column={column}
            width={widths[at] ?? 0}
            row={row}
            index={index}
            lead={at === 0 && pinned ? <PinnedLabel label={props.pinnedRowLabel} testID={`${testID}-pinned-label`} /> : undefined}
          />
        ))}
        {pinned && <PinnedAccent theme={theme} testID={`${testID}-pinned-accent`} />}
      </Box>
      {expansion && expanded && expansion.isRowExpandable?.(row) !== false && (
        <Box testID={`${testID}-detail`} {...webData({ slot: 'row-detail' })} bordered="bottom" borderColor={TABLE_INK.rule} p={2}>
          {callerContent(expansion.render(row, index), theme, drawn.type)}
        </Box>
      )}
    </>
  );
};

export { rowIdOf };
