import * as React from 'react';
import { Text, View } from 'react-native';

import { GridCell, type CellContext } from './ScheduleGrid.cells.native';
import { SCHEDULE_GRID_METRICS as M } from './ScheduleGrid.metrics';
import {
  dayColumnStyle,
  groupTitleStyle,
  headerLabelStyle,
  headerNoteStyle,
  nameColumnStyle,
  personLineStyle,
  skeletonStyle,
  textStyle,
  totalColumnStyle,
  totalTextStyle,
  type GridLook,
} from './ScheduleGrid.styles.native';
import type { ScheduleGridCell, ScheduleGridColumn, ScheduleGridRow } from './ScheduleGrid.types';
import { keepDatesWhole, keepRangesWhole } from './schedule-grid-text';
import { ScheduleNameCell } from './ScheduleNameCell.native';
import type { RowHalfProps, RowHeights } from './useRowHeights.native';
import type { RowPlaces } from './useRowPlaces.native';
import { renderTextChildren } from '../../../platform/text-children';
import { webData } from '../../../platform/web-data';

/** What every line of one grid is drawn from. */
export interface GridDraw {
  look: GridLook;
  columns: readonly ScheduleGridColumn[];
  /** Present when the grid has a last column. */
  totalLabel?: string;
  cell: (rowId: string, day: number) => ScheduleGridCell;
  context: CellContext;
  heights: RowHeights;
  places: RowPlaces;
  testId: string;
}

/** The host's words above the names; `measureProps` reports the height they need, and the box is the header's whole. */
export function Corner({ children, look, testId, measureProps }: {
  children: React.ReactNode;
  look: GridLook;
  testId: string;
  measureProps: RowHalfProps;
}): React.JSX.Element {
  const pad = look.theme.spacing(0.5);
  return (
    <View role="cell" testID={`${testId}-corner`} style={nameColumnStyle(look)}>
      <View {...measureProps} style={{ paddingTop: pad, paddingRight: pad }}>
        {renderTextChildren(keepRangesWhole(children), headerNoteStyle(look))}
      </View>
    </View>
  );
}

/** One day's label, its count and the host's own figure under them. */
function ColumnHeader({ column, day, look, testId }: { column: ScheduleGridColumn; day: number; look: GridLook; testId: string }): React.JSX.Element {
  const { theme } = look;
  return (
    <View role="columnheader" style={[dayColumnStyle(look), { padding: theme.spacing(0.5) }]}>
      <Text {...webData({ sgCol: 'full' })} style={headerLabelStyle(look, Boolean(column.today), Boolean(column.past))}>{keepDatesWhole(column.label)}</Text>
      {column.sublabel ? <Text style={headerNoteStyle(look)}>{column.sublabel}</Text> : null}
      {column.adornment ? (
        <View testID={`${testId}-adornment-${day}`} style={{ marginTop: theme.spacing(0.5) }}>
          {renderTextChildren(column.adornment, headerNoteStyle(look))}
        </View>
      ) : null}
    </View>
  );
}

/** The days' headers and the last column's. */
export function HeaderDays({ look, columns, totalLabel, testId }: GridDraw): React.JSX.Element {
  return (
    <>
      {columns.map((column, day) => (
        <ColumnHeader key={`${day}-${column.label}`} column={column} day={day} look={look} testId={testId} />
      ))}
      {totalLabel !== undefined ? (
        <View role="columnheader" style={[totalColumnStyle(look), { alignSelf: 'flex-end', paddingVertical: look.theme.spacing(0.5) }]}>
          <Text style={totalTextStyle(look)}>{totalLabel}</Text>
        </View>
      ) : null}
    </>
  );
}

const NAME_SIZES = { name: M.rowName, meta: M.rowMeta, chipsTop: 0.5 };

/** The first column of a person's line; `measureProps` reports the height its words need. */
export function NameColumn({ row, look, reach, measureProps }: {
  row: ScheduleGridRow;
  look: GridLook;
  /** The height the days came to. */
  reach: number | undefined;
  measureProps: RowHalfProps;
}): React.JSX.Element {
  return (
    <View
      role="rowheader"
      style={[nameColumnStyle(look), { minHeight: reach, justifyContent: 'center', paddingRight: look.theme.spacing(0.5) }]}
    >
      <View {...measureProps}>
        <ScheduleNameCell row={row} look={look} sizes={NAME_SIZES} />
      </View>
    </View>
  );
}

/** A person's days and their total. */
export function PersonDays({ row, draw }: { row: ScheduleGridRow; draw: GridDraw }): React.JSX.Element {
  const { look, columns, cell, context, totalLabel } = draw;
  return (
    <>
      {columns.map((column, day) => (
        <GridCell key={`${day}-${column.label}`} row={row} day={day} column={column} cell={cell(row.id, day)} context={context} />
      ))}
      {totalLabel !== undefined ? (
        <View role="cell" style={[totalColumnStyle(look), { alignSelf: 'center' }]}>
          {row.total ? (
            <Text numberOfLines={1} style={totalTextStyle(look)}>
              {row.total}
            </Text>
          ) : null}
        </View>
      ) : null}
    </>
  );
}

export function GroupTitle({ title, look }: { title: string; look: GridLook }): React.JSX.Element {
  // The group's own label says it; a screen reader would hear the capitals twice.
  return (
    <Text aria-hidden style={groupTitleStyle(look)}>
      {title}
    </Text>
  );
}

/** Four quiet lines while the rows load: a name and its days, the total's column empty so the days keep under their headers. */
export function SkeletonLines({ draw, part }: { draw: GridDraw; part: 'names' | 'days' }): React.JSX.Element {
  const { look, columns, totalLabel, testId } = draw;
  const box = skeletonStyle(look);
  return (
    <>
      {Array.from({ length: M.skeletonRows }, (_, index) => (
        <View key={index} aria-hidden testID={part === 'names' ? undefined : `${testId}-loading`} style={personLineStyle(look)}>
          {part === 'names' ? (
            <View style={[nameColumnStyle(look), box]} />
          ) : (
            columns.map((column, day) => <View key={`${day}-${column.label}`} style={[dayColumnStyle(look), box]} />)
          )}
          {part === 'days' && totalLabel !== undefined ? <View style={totalColumnStyle(look)} /> : null}
        </View>
      ))}
    </>
  );
}

/** The host's error or empty node, across the grid. */
export function MessageRow({ children, draw }: { children: React.ReactNode; draw: GridDraw }): React.JSX.Element | null {
  if (children === null || children === undefined || children === false) return null;
  const { theme } = draw.look;
  return (
    <View role="row" testID={`${draw.testId}-message`}>
      <View role="cell">{renderTextChildren(children, textStyle(theme, { size: M.rowName, color: theme.palette.text.primary }))}</View>
    </View>
  );
}
