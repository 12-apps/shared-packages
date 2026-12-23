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
import { ariaSortOf, sortedLabel } from '../../../platform/sort-a11y';
import { TAP_FLOOR_PX } from '../../../platform/tap-reach';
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
import { cellValue } from './DataGrid.rows';
import { sortWordsOf } from './DataGrid.sort-words';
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

/** The rule under the header and every row: `bordered`'s default width, in px. */
const GRID_RULE_WIDTH = 1;

/**
 * The sort button: a row of label and icon, never under the tap floor either
 * way. It reaches over its cell's vertical padding (R2-U1), so the floor fits
 * inside the header's own height and never grows it.
 */
const sortButtonBox = (theme: UiTheme): ViewStyle => ({
  flexDirection: 'row',
  alignItems: 'center',
  gap: dp(theme, GRID_HEADER_GAP),
  minHeight: dp(theme, TAP_FLOOR_PX),
  minWidth: dp(theme, TAP_FLOOR_PX),
  marginVertical: -dp(theme, GRID_CELL_PADDING[0]),
});

/**
 * The expand chevron's press area: the control cell, its column's width by
 * its row's height above the rule (R2-U1), so a finger needs no aim at the
 * 24 px glyph and the row keeps its height. A compact row under the tap floor
 * reaches the rest above and below through `hitSlop`, and is never grown to
 * hold it.
 */
export const expandBox = (drawn: { control: number; rowHeight: number }): ViewStyle => ({
  width: drawn.control,
  height: drawn.rowHeight - GRID_RULE_WIDTH,
  alignItems: 'center',
  justifyContent: 'center',
});

/** What a compact row's expand area reaches past the row, above and below, to the tap floor. */
export const expandTapReach = (drawn: { theme: UiTheme; rowHeight: number }): { top: number; bottom: number } => {
  const drawnHeight = drawn.rowHeight - GRID_RULE_WIDTH;
  const reach = Math.max(0, Math.ceil((dp(drawn.theme, TAP_FLOOR_PX) - drawnHeight) / 2));
  return { top: reach, bottom: reach };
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
      {...webAria({ 'aria-sort': ariaSortOf(dir) })}
      {...webData({ slot: 'header-cell', sort: dir ?? 'none' })}
      style={cellBox(theme, width)}
    >
      {sortable ? (
        <Pressable
          testID={`${testID}-sort`}
          role="button"
          aria-label={sortedLabel(column.ariaLabel ?? props.copy.sortBy(String(column.header)), dir, sortWordsOf(props.copy))}
          onPress={() => state.onSort(column.id)}
          style={sortButtonBox(theme)}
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

export const DataCell = <T extends Record<string, unknown>>({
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
export const RowControls = <T extends Record<string, unknown>>({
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
              hitSlop={expandTapReach(drawn)}
              style={expandBox(drawn)}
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

export { rowIdOf };

/** A sequence number per object id, so the same id object keeps the same key across sorts. */
const objectIdKeys = new WeakMap<object, number>();
let nextObjectIdKey = 0;

/**
 * A row's React and `FlatList` key (R2-C1). Its id when that is a string or a
 * number; an object id (whose `String` is "[object Object]" for every row)
 * gets its own sequence number, held as long as the object lives; anything
 * else falls back to the row's index. The leading NUL keeps either from
 * meeting a caller's string id. The selection keeps `rowIdOf`.
 */
export const rowKeyOf = <T,>(row: T, index: number, getRowId?: (row: T, index: number) => string | number): string => {
  const id: unknown = rowIdOf(row, index, getRowId);
  if (typeof id === 'string' || typeof id === 'number') return String(id);
  if ((typeof id === 'object' && id !== null) || typeof id === 'function') {
    let key = objectIdKeys.get(id);
    if (key === undefined) {
      key = nextObjectIdKey++;
      objectIdKeys.set(id, key);
    }
    return `\u0000object-id-${key}`;
  }
  return `\u0000row-${index}`;
};
