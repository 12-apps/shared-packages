import React from 'react';
import { Platform, Pressable, useWindowDimensions, View, type TextStyle, type ViewStyle } from 'react-native';

import { Icon } from '../../../icons/Icon.native';
import { webAria } from '../../../platform/aria';
import { ariaSortOf, sortedLabel } from '../../../platform/sort-a11y';
import { plainText, renderTextChildren } from '../../../platform/text-children';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';
import { Checkbox } from '../../form/Checkbox/Checkbox.native';
import type { BoxBackground, BoxTint } from '../../layout/Box/Box.base';
import { Box } from '../../layout/Box/Box.native';
import { sortWordsOf } from '../DataGrid/DataGrid.sort-words';
import { TEXT_NUMERIC_LINE_HEIGHT } from '../../typography/Text/Text.metrics';
import { Text } from '../../typography/Text/Text.native';

import { TABLE_INK, TABLE_VARIANT_INK, type TableVariantInk } from './Table.ink';
import { TABLE_DENSITY_METRICS } from './Table.metrics';
import { nextSortDirection, selectAllState } from './Table.model';
import type { ColumnConfig, SortConfig, TableDensity, TableLabels, TableProps, TableVerticalAlign } from './Table.types.native';
import {
  CELL_CLIP,
  cellName,
  cellNameProps,
  cellText,
  comparedCellName,
  fontScaleCap,
  keepsWhole,
  linesThatFit,
  textRoom,
} from './TableCell.native';

const dp = (theme: UiTheme, design: number): number => design * theme.density.factor;

const JUSTIFY = { left: 'flex-start', center: 'center', right: 'flex-end' } as const;
const PLACE = { top: 'flex-start', middle: 'center', bottom: 'flex-end' } as const;

/** A shaded or vertically placed column's cell: as tall as its row, on the hover ground, its content where it was put. */
const columnLook = (
  theme: UiTheme,
  shaded: boolean | undefined,
  verticalAlign: TableVerticalAlign | undefined,
): ViewStyle | undefined =>
  shaded || verticalAlign
    ? {
        alignSelf: 'stretch',
        alignItems: PLACE[verticalAlign ?? 'middle'],
        ...(shaded ? { backgroundColor: theme.palette.action.hover } : {}),
      }
    : undefined;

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
const CheckCell: React.FC<{ width: number; role: 'columnheader' | 'cell'; children: React.ReactNode }> = ({
  width,
  role,
  children,
}) => (
  <View role={role} style={{ width, alignItems: 'center', justifyContent: 'center' }}>
    {children}
  </View>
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
  testID: string;
}

/** Whether the table compares (FUT-9402): its cells are named by their rows or by words of their own. */
const compares = (columns: readonly ColumnConfig[]): boolean =>
  columns.some(column => column.rowHeader === true || column.cellLabel !== undefined);

/**
 * Content held to its column: a word wider than the column breaks inside it.
 * Drawn straight in the cell's row, react-native-web gives it its longest
 * word's width and the cell's clip cuts it.
 */
const Held: React.FC<{ children: React.ReactNode }> = ({ children }) => <View style={HELD}>{children}</View>;
const HELD: ViewStyle = { flexShrink: 1, minWidth: 0 };

/** What a header cell shows: the column's `header`, its bare text drawn as a label, else the `label`. */
const headerContent = (column: ColumnConfig, theme: UiTheme, density: TableDensity): React.ReactNode => {
  const drawn = column.header ?? column.label;
  const text = plainText(drawn);
  if (text === null) return callerContent(drawn, theme, density);
  return (
    <Text weight="medium" color={TABLE_INK.headerText} size={TABLE_DENSITY_METRICS[density].fontSize}>
      {text}
    </Text>
  );
};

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
  /** Whether what it shows is held to the column (see {@link Held}). */
  held: boolean;
  testID: string;
}> = ({ theme, column, width, density, labels, sortable, sortConfig, onSortChange, held, testID }) => {
  const padding = TABLE_DENSITY_METRICS[density].headerPadding;
  const look = columnLook(theme, column.shaded, column.headerVerticalAlign ?? column.verticalAlign);
  const style: ViewStyle = { ...cellStyle(theme, width, padding, column.align), ...look };
  const content = headerContent(column, theme, density);
  const label = held ? <Held>{content}</Held> : content;
  const name = column.header ? { 'aria-label': column.label } : undefined;
  if (!sortable || column.sortable === false) {
    return (
      <View testID={testID} role="columnheader" {...name} style={style}>
        {label}
      </View>
    );
  }
  const sorted = sortConfig?.key === column.key ? sortConfig.direction : undefined;
  // The button's name says the direction (FUT-8559): a device never hears the web's `aria-sort`.
  // The header box is the column's width and a row, so the button stretches to the row's height
  // and centres its label as a plain header does.
  return (
    <View role="columnheader" {...name} style={{ width, flexDirection: 'row' }} {...webAria({ 'aria-sort': ariaSortOf(sorted) })}>
      <Pressable
        testID={testID}
        role="button"
        aria-label={sortedLabel(labels.sortBy(column.label), sorted, sortWordsOf(labels))}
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
    </View>
  );
};

export const HeaderRow: React.FC<HeaderProps> = props => {
  const { theme, columns, widths, leading, selectable, selectedCount, rowCount, testID } = props;
  const ink = props.ink ?? TABLE_VARIANT_INK.default;
  return (
    <Box
      testID={testID}
      role="row"
      direction="row"
      bg={ink.headerBg}
      tint={ink.headerTint}
      bordered="bottom"
      borderColor={TABLE_INK.rule}
      borderWidth={ink.headerRule}
    >
      {selectable && (
        <CheckCell width={leading} role="columnheader">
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
          held={column.header !== undefined || compares(columns)}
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
  maxScale?: number,
): React.ReactNode => {
  if (content === null || content === undefined || typeof content === 'boolean') return null;
  const text = plainText(content);
  if (text !== null) {
    return (
      <Text size={TABLE_DENSITY_METRICS[density].fontSize} lines={lines} maxFontSizeMultiplier={maxScale}>
        {text}
      </Text>
    );
  }
  // The text runs among a caller's elements take the same cap, so a fixed row's text never outgrows it (FUT-8673).
  return renderTextChildren(content, cellTextStyle(theme, density), undefined, maxScale);
};

/** The room for text in a virtual row of `height` dp: inside the cell's padding and the row's bottom rule. */
const rowRoom = (theme: UiTheme, density: TableDensity, height: number): number =>
  textRoom(height, dp(theme, TABLE_DENSITY_METRICS[density].cellPadding[0]));

/**
 * How many lines of a cell's text fit a virtual row's fixed height, inside the
 * cell's padding and the row's bottom rule, at the reader's font scale
 * (FUT-8555); at least one. A row of no fixed height wraps freely. The text
 * ends its last line with an ellipsis instead of being cut mid-glyph by the
 * row's clip.
 */
export const cellLines = (
  theme: UiTheme,
  density: TableDensity,
  height: number | undefined,
  fontScale = 1,
): number | undefined => {
  if (height === undefined) return undefined;
  const { fontSize } = TABLE_DENSITY_METRICS[density];
  return linesThatFit(rowRoom(theme, density, height), fontSize * TEXT_NUMERIC_LINE_HEIGHT, fontScale);
};

/**
 * The largest font scale a virtual row's text may take (`maxFontSizeMultiplier`):
 * the one at which one line still fits the row, never under 1 (FUT-8555). A
 * virtual row cannot grow, every row sits at the same pitch, so a reader's
 * larger text stops where one line would be cut by the row's clip.
 */
export const cellScaleCap = (theme: UiTheme, density: TableDensity, height: number | undefined): number | undefined => {
  if (height === undefined) return undefined;
  const { fontSize } = TABLE_DENSITY_METRICS[density];
  return fontScaleCap(rowRoom(theme, density, height), fontSize * TEXT_NUMERIC_LINE_HEIGHT);
};

/**
 * Whether a cell's text may end in an ellipsis: a text column's may. A number,
 * or a right- or centre-aligned column's value (an amount, a count), is never
 * cut: it wraps within the row instead, as on the web, so the value stays whole.
 */
const cellClamps = (column: ColumnConfig, value: unknown): boolean => !keepsWhole(column, value);

/** A body cell's content: the caller's `renderCell`, else the column's `render`, else the value as text. */
const cellContent = (props: RowProps, column: ColumnConfig, fontScale: number): React.ReactNode => {
  const value = props.rowData[column.key];
  const lines = cellClamps(column, value) ? cellLines(props.theme, props.density, props.height, fontScale) : undefined;
  const cap = cellScaleCap(props.theme, props.density, props.height);
  if (props.renderCell) {
    return callerContent(props.renderCell(value, column, props.rowData, props.index), props.theme, props.density, lines, cap);
  }
  if (column.render) return callerContent(column.render(value, props.rowData), props.theme, props.density, lines, cap);
  return (
    <Text size={TABLE_DENSITY_METRICS[props.density].fontSize} lines={lines} maxFontSizeMultiplier={cap}>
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

/** The words a cell is known by: its column's `cellLabel`, else the text it shows; null when it has neither. */
const cellWords = (props: RowProps, column: ColumnConfig, content: React.ReactNode): string | null =>
  column.cellLabel?.(props.rowData[column.key], props.rowData) || cellText(content);

/** The row's own name: the words of its `rowHeader` cells. */
const rowName = (props: RowProps, contents: React.ReactNode[]): string | undefined =>
  props.columns
    .map((column, at) => (column.rowHeader ? cellWords(props, column, contents[at]) : null))
    .filter(Boolean)
    .join(', ') || undefined;

/**
 * How a screen reader names one cell. A device hears the row, the column and
 * the value; react-native-web's grid roles pair the first two themselves, so
 * there a cell carries only its `cellLabel`. A table with neither a
 * `rowHeader` nor a `cellLabel` keeps the name it always had.
 */
const spokenProps = (props: RowProps, column: ColumnConfig, content: React.ReactNode, row: string | undefined) => {
  if (Platform.OS === 'web') {
    const words = column.cellLabel?.(props.rowData[column.key], props.rowData);
    return words ? { 'aria-label': words } : {};
  }
  if (!compares(props.columns)) return cellNameProps(cellName(column.label, content));
  return cellNameProps(comparedCellName(column.rowHeader ? undefined : row, column.label, cellWords(props, column, content)));
};

export const BodyRow: React.FC<RowProps> = props => {
  const { theme, columns, widths, leading, selectable, selected, index, testID } = props;
  const { fontScale } = useWindowDimensions();
  const fill = rowFill(props);
  const size = rowSize(props);
  const contents = columns.map(column => cellContent(props, column, fontScale));
  const row = rowName(props, contents);
  const held = compares(columns);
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
      role="row"
      aria-selected={selectable ? selected : undefined}
    >
      {selectable && (
        <CheckCell width={leading} role="cell">
          <Checkbox
            checked={selected}
            aria-label={props.labels.selectRow(index + 1)}
            testID={`${testID}-select`}
            onChange={(_event, checked) => props.onSelect(checked)}
          />
        </CheckCell>
      )}
      {columns.map((column, at) => {
        const content = contents[at];
        return (
          // The cell clips (FUT-8543): whatever it holds never paints over the next column.
          // On a device it says its column (FUT-8553), and its row when one is named (FUT-9402).
          <View
            key={column.key}
            role={column.rowHeader ? 'rowheader' : 'cell'}
            {...spokenProps(props, column, content, row)}
            style={[
              cellStyle(theme, widths[at] ?? 0, TABLE_DENSITY_METRICS[props.density].cellPadding, column.align),
              columnLook(theme, column.shaded, column.verticalAlign),
              CELL_CLIP,
            ]}
          >
            {held ? <Held>{content}</Held> : content}
          </View>
        );
      })}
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
