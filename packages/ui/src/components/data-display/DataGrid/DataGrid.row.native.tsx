/**
 * The native grid's body row (FUT-7813): its control cells, one cell per
 * visible column at the header's widths, the pinned row's wash, label and
 * accent, and the row's detail below it when it is expanded.
 */
import React from 'react';

import { webData } from '../../../platform/web-data';
import { Box } from '../../layout/Box/Box.native';
import { TABLE_INK } from '../Table/Table.ink';
import { callerContent } from '../Table/TableParts.native';

import { DataCell, RowControls, type GridDrawn } from './DataGrid.parts.native';
import { PinnedAccent, PinnedLabel, pinnedRowWash } from './DataGrid.pinned.native';
import { rowIdOf } from './DataGrid.state';

/** An expanded row's detail, drawn only when the row is expanded and the caller lets it expand. */
const RowDetail = <T extends Record<string, unknown>>({
  drawn,
  row,
  index,
  testID,
}: {
  drawn: GridDrawn<T>;
  row: T;
  index: number;
  testID: string;
}): React.JSX.Element | null => {
  const expansion = drawn.props.expansion;
  if (!expansion || expansion.isRowExpandable?.(row) === false) return null;
  return (
    <Box testID={`${testID}-detail`} {...webData({ slot: 'row-detail' })} bordered="bottom" borderColor={TABLE_INK.rule} p={2}>
      {callerContent(expansion.render(row, index), drawn.theme, drawn.type)}
    </Box>
  );
};

/** The row's own box: a fixed pitch in a virtual body, a floor elsewhere. */
const rowBox = <T extends Record<string, unknown>>(drawn: GridDrawn<T>) =>
  drawn.fixed ? { height: drawn.rowHeight, overflow: 'hidden' as const } : { minHeight: drawn.rowHeight };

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
  const label = pinned ? <PinnedLabel label={props.pinnedRowLabel} testID={`${testID}-pinned-label`} /> : undefined;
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
        style={rowBox(drawn)}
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
            lead={at === 0 ? label : undefined}
            leadName={pinned && at === 0 ? props.pinnedRowLabel : undefined}
          />
        ))}
        {pinned && <PinnedAccent theme={theme} testID={`${testID}-pinned-accent`} />}
      </Box>
      {expanded && <RowDetail drawn={drawn} row={row} index={index} testID={testID} />}
    </>
  );
};
