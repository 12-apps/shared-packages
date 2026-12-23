import React from 'react';
import { Pressable, View, type TextStyle, type ViewStyle } from 'react-native';

import { Icon } from '../../../icons/Icon.native';
import { plainText, renderTextChildren } from '../../../platform/text-children';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';
import { Checkbox } from '../../form/Checkbox/Checkbox.native';
import type { BoxBackground, BoxTint } from '../../layout/Box/Box.base';
import { Box } from '../../layout/Box/Box.native';
import { TEXT_NUMERIC_LINE_HEIGHT } from '../../typography/Text/Text.metrics';
import { Text } from '../../typography/Text/Text.native';

import { TABLE_INK, TABLE_VARIANT_INK, type TableVariantInk } from './Table.ink';
import { TABLE_DENSITY_METRICS } from './Table.metrics';
import { nextSortDirection, selectAllState } from './Table.model';
import type { ColumnConfig, SortConfig, TableDensity, TableLabels, TableProps } from './Table.types.native';

const dp = (theme: UiTheme, design: number): number => design * theme.density.factor;

const JUSTIFY = { left: 'flex-start', center: 'center', right: 'flex-end' } as const;

/** One cell's box: its column's width and the density's padding. */
const cellStyle = (
  theme: UiTheme,
  width: number,
  padding: readonly [number, number],
  align: ColumnConfig['align'],
): ViewStyle => ({
  width,
  paddingVertical: dp(theme, padding[0]),
  paddingHorizontal: dp(theme, padding[1]),
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: JUSTIFY[align ?? 'left'],
});

/** The checkbox column: the same width in the header and in every row. */
const CheckCell: React.FC<{ width: number; children: React.ReactNode }> = ({ width, children }) => (
  <View style={{ width, alignItems: 'center', justifyContent: 'center' }}>{children}</View>
);

interface HeaderProps {
  theme: UiTheme;
  columns: ColumnConfig[];
  widths: number[];
  leading: number;
  density: TableDensity;
  labels: TableLabels;
  sortable: boolean;
  sortConfig?: SortConfig;
  onSortChange?: TableProps['onSortChange'];
  selectable: boolean;
  selectedCount: number;
  rowCount: number;
  onSelectAll: (selected: boolean) => void;
  /** The variant's header fill; part A's when unset. */
  ink?: TableVariantInk;
  /** Room kept clear at the last label's end for the column menu's toggle, in dp. */
  testID: string;
}

/** A header label; a sortable column's is a button that names its column and shows its direction. */
const HeaderCell: React.FC<{
  theme: UiTheme;
  column: ColumnConfig;
  width: number;
  density: TableDensity;
  labels: TableLabels;
  sortable: boolean;
  sortConfig?: SortConfig;
  onSortChange?: TableProps['onSortChange'];
  testID: string;
}> = ({ theme, column, width, density, labels, sortable, sortConfig, onSortChange, testID }) => {
  const padding = TABLE_DENSITY_METRICS[density].headerPadding;
  const style: ViewStyle = cellStyle(theme, width, padding, column.align);
  const label = (
    <Text weight="medium" color={TABLE_INK.headerText} size={TABLE_DENSITY_METRICS[density].fontSize}>
      {column.label}
    </Text>
  );
  if (!sortable || column.sortable === false) {
    return (
      <View testID={testID} style={style}>
        {label}
      </View>
    );
  }
  const sorted = sortConfig?.key === column.key ? sortConfig.direction : undefined;
  return (
    <Pressable
      testID={testID}
      role="button"
      aria-label={labels.sortBy(column.label)}
      onPress={() => onSortChange?.(column.key, nextSortDirection(sortConfig, column.key))}
      style={style}
    >
      {label}
      {sorted && (
        <Icon
          name={sorted === 'asc' ? 'ArrowUpward' : 'ArrowDownward'}
          size="sm"
          color={TABLE_INK.sortIcon}
          testID={`${testID}-sort-${sorted}`}
        />
      )}
    </Pressable>
  );
};

export const HeaderRow: React.FC<HeaderProps> = props => {
  const { theme, columns, widths, leading, selectable, selectedCount, rowCount, testID } = props;
  const ink = props.ink ?? TABLE_VARIANT_INK.default;
  return (
    <Box
      testID={testID}
      direction="row"
      bg={ink.headerBg}
      tint={ink.headerTint}
      bordered="bottom"
      borderColor={TABLE_INK.rule}
    >
      {selectable && (
        <CheckCell width={leading}>
          <Checkbox
            {...selectAllState(selectedCount, rowCount)}
            aria-label={props.labels.selectAllRows}
            testID={`${testID}-select-all`}
            onChange={(_event, checked) => props.onSelectAll(checked)}
          />
        </CheckCell>
      )}
      {columns.map((column, index) => (
        <HeaderCell
          key={column.key}
          theme={theme}
          column={column}
          width={widths[index] ?? 0}
          density={props.density}
          labels={props.labels}
          sortable={props.sortable}
          sortConfig={props.sortConfig}
          onSortChange={props.onSortChange}
          testID={`${testID}-${column.key}`}
        />
      ))}
    </Box>
  );
};

interface RowProps {
  theme: UiTheme;
  rowData: Record<string, unknown>;
  index: number;
  columns: ColumnConfig[];
  widths: number[];
  leading: number;
  density: TableDensity;
  labels: TableLabels;
  selectable: boolean;
  selected: boolean;
  onSelect: (selected: boolean) => void;
  onRowClick?: TableProps['onRowClick'];
  renderCell?: TableProps['renderCell'];
  /** An even row's stripe (`variant="striped"`); a selected row keeps its own fill. */
  stripeFill?: { bg?: BoxBackground; tint?: BoxTint };
  /** A virtual row's fixed height in dp, in place of the density's minimum. */
  height?: number;
  testID: string;
}

/** The style a caller's bare text takes in a cell or a custom row: the cell's own type at the table's density. */
export const cellTextStyle = (theme: UiTheme, density: TableDensity): TextStyle => ({
  ...muiTypeStyle(theme, 'body2', dp(theme, TABLE_DENSITY_METRICS[density].fontSize)),
  color: theme.palette.text.primary,
});

/**
 * A caller's cell or row output, safe for a View: React Native throws on a bare string or
 * number there, so text runs are wrapped in a Text and elements render as given.
 */
export const callerContent = (
  content: React.ReactNode,
  theme: UiTheme,
  density: TableDensity,
  lines?: number,
): React.ReactNode => {
  if (content === null || content === undefined || typeof content === 'boolean') return null;
  const text = plainText(content);
  if (text !== null) {
    return (
      <Text size={TABLE_DENSITY_METRICS[density].fontSize} lines={lines}>
        {text}
      </Text>
    );
  }
  return renderTextChildren(content, cellTextStyle(theme, density));
};

/**
 * How many lines of a cell's text fit a virtual row's fixed height, inside the
 * cell's padding and the row's bottom rule; at least one. A row of no fixed
 * height wraps freely. The text ends its last line with an ellipsis instead
 * of being cut mid-glyph by the row's clip.
 */
export const cellLines = (theme: UiTheme, density: TableDensity, height: number | undefined): number | undefined => {
  if (height === undefined) return undefined;
  const { cellPadding, fontSize } = TABLE_DENSITY_METRICS[density];
  const room = height - 2 * dp(theme, cellPadding[0]) - 1;
  return Math.max(1, Math.floor(room / (fontSize * TEXT_NUMERIC_LINE_HEIGHT)));
};

/**
 * Whether a cell's text may end in an ellipsis: a text column's may. A number,
 * or a right- or centre-aligned column's value (an amount, a count), is never
 * cut: it wraps within the row instead, as on the web, so the value stays whole.
 */
const cellClamps = (column: ColumnConfig, value: unknown): boolean =>
  typeof value !== 'number' && column.align !== 'right' && column.align !== 'center';

/** A body cell's content: the caller's `renderCell`, else the column's `render`, else the value as text. */
const cellContent = (props: RowProps, column: ColumnConfig): React.ReactNode => {
  const value = props.rowData[column.key];
  const lines = cellClamps(column, value) ? cellLines(props.theme, props.density, props.height) : undefined;
  if (props.renderCell) {
    return callerContent(props.renderCell(value, column, props.rowData, props.index), props.theme, props.density, lines);
  }
  if (column.render) return callerContent(column.render(value, props.rowData), props.theme, props.density, lines);
  return (
    <Text size={TABLE_DENSITY_METRICS[props.density].fontSize} lines={lines}>
      {value === undefined || value === null ? '' : String(value as string)}
    </Text>
  );
};

/** A row's fill: the selected ink, else its stripe, else the plain row ink. */
const rowFill = (props: RowProps): { bg: BoxBackground; tint?: BoxTint } => {
  if (props.selected) return { bg: TABLE_INK.selectedRowBg };
  return { bg: props.stripeFill?.bg ?? TABLE_INK.rowBg, tint: props.stripeFill?.tint };
};

/** A row's height: a virtual row is held to its fixed height and clips; any other grows from the density's minimum. */
const rowSize = (props: RowProps): { overflow?: 'hidden'; style: ViewStyle } =>
  props.height === undefined
    ? { style: { minHeight: dp(props.theme, TABLE_DENSITY_METRICS[props.density].rowHeight) } }
    : { overflow: 'hidden', style: { height: props.height } };

export const BodyRow: React.FC<RowProps> = props => {
  const { theme, columns, widths, leading, selectable, selected, index, testID } = props;
  const fill = rowFill(props);
  const size = rowSize(props);
  const cells = (
    <Box
      direction="row"
      align="center"
      bg={fill.bg}
      tint={fill.tint}
      bordered="bottom"
      borderColor={TABLE_INK.rule}
      overflow={size.overflow}
      style={size.style}
      testID={testID}
      aria-selected={selectable ? selected : undefined}
    >
      {selectable && (
        <CheckCell width={leading}>
          <Checkbox
            checked={selected}
            aria-label={props.labels.selectRow(index + 1)}
            testID={`${testID}-select`}
            onChange={(_event, checked) => props.onSelect(checked)}
          />
        </CheckCell>
      )}
      {columns.map((column, at) => (
        <View
          key={column.key}
          style={cellStyle(theme, widths[at] ?? 0, TABLE_DENSITY_METRICS[props.density].cellPadding, column.align)}
        >
          {cellContent(props, column)}
        </View>
      ))}
    </Box>
  );
  if (!props.onRowClick) return cells;
  const onRowClick = props.onRowClick;
  return (
    <Pressable onPress={() => onRowClick(props.rowData, index)} testID={`${testID}-press`}>
      {cells}
    </Pressable>
  );
};
