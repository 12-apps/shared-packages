/**
 * The DataViews bodies on the native renderer, as the web's
 * (`data-views-grid-bodies.tsx`): the table (the native `DataGrid`), the list,
 * the board and the cards, picked from the layout context, with the select-all
 * strip over the layouts that have no header row. The DOM-only parts of the
 * web's table wrapper (the cell padding and font `sx`, the sticky-head
 * observer) are the native grid's own `density` and `stickyHeader` here; see
 * NATIVE-NOTES.md.
 */
import * as React from "react";

import type { InlineLevel } from "../../../platform/inline-level";
import { DataGrid } from "../DataGrid/DataGrid.native";
import { PinnedLabel } from "../DataGrid/DataGrid.pinned.native";
import type { GridColumn, GridSort } from "../DataGrid/DataGrid.types";
import { Box } from "../../layout/Box/Box.native";

import { DataViewsBoard } from "./DataViewsBoard.native";
import type { BoardConfig } from "./data-views-board.core";
import { CardBody } from "./data-views-card-body.native";
import { useDataViewsCopy } from "./data-views-copy-context";
import {
  DENSITY_BOARD_SCALE,
  DENSITY_ROW_PADDING,
  cardScaleForZoom,
  cardTargetWidthFor,
  useDataViewsLayout,
  type DataViewsDensity,
} from "./data-views-layout-context.native";
import { PinnedSlot, pinnedMarkOf, type PinnedMark } from "./data-views-pinned-slot.native";
import { toGridExpansion, type DataViewRowDetail } from "./data-views-row-detail";
import { SelectAllStrip } from "./data-views-select-all-strip.native";
import { stickyGridHeader } from "./data-views-sticky-head.native";
import type { DataViewCardSelection } from "./data-views-types.base";
import { ListCardGroup } from "./list-card-group.native";
import type { ListGroupConfig } from "./list-card-rails.core";
import type { DataViewsController } from "./use-data-views-state.core";

interface GridBodyProps<T extends Record<string, unknown>> {
  rows: T[];
  columns: GridColumn<T>[];
  getRowId: (row: T) => string | number;
  selectedIds: Array<string | number>;
  onChangeSelected: (ids: Array<string | number>) => void;
  selectable: boolean;
  sortBy: GridSort[];
  onChangeSortBy: (next: GridSort[]) => void;
  sortMode: "client" | "server";
  rowDetail?: DataViewRowDetail<T>;
  testID?: string;
  emptyState?: React.ReactNode;
  stickyHead?: boolean;
  pinnedRowId?: string | number | null;
  pinnedRowLabel?: string;
}

/** The table: the native grid, compact, with the page's selection, sort, row detail and pinned row. */
function GridBody<T extends Record<string, unknown>>({
  rows,
  columns,
  getRowId,
  selectedIds,
  onChangeSelected,
  selectable,
  sortBy,
  onChangeSortBy,
  sortMode,
  rowDetail,
  testID,
  emptyState,
  stickyHead = false,
  pinnedRowId,
  pinnedRowLabel,
}: GridBodyProps<T>): React.JSX.Element {
  const copy = useDataViewsCopy();
  return (
    <Box mt={1.5}>
      <DataGrid<T>
        rows={rows}
        columns={columns}
        getRowId={getRowId}
        virtualizeRows={false}
        density="compact"
        rowHeight={36}
        headerHeight={36}
        selection={selectable ? { mode: "multi", selectedRowIds: selectedIds, onChangeSelected } : { mode: "none" }}
        sorting={{ mode: sortMode, sortBy, onChangeSortBy }}
        expansion={toGridExpansion(rowDetail, copy)}
        testID={testID}
        emptyState={emptyState}
        emptyText={copy.grid.emptyFilteredTitle}
        copy={copy.grid}
        {...stickyGridHeader(stickyHead)}
        {...(pinnedRowId == null ? {} : { pinnedRowId, pinnedRowLabel })}
      />
    </Box>
  );
}

interface ListBodyProps<T extends Record<string, unknown>> {
  rows: T[];
  renderListRow: (row: T, selection: DataViewCardSelection) => React.ReactNode;
  getRowId: (row: T) => string | number;
  selectedIds: Set<string | number>;
  onToggleId?: (id: string | number) => void;
  rowGap: number;
  group?: ListGroupConfig<T>;
  density: DataViewsDensity;
  pinned?: PinnedMark<T>;
  testID?: string;
  emptyState?: React.ReactNode;
}

/** The list: the host's rows, in a `ListCardGroup` that owns their columns when the host gives one. */
function ListBody<T extends Record<string, unknown>>({
  rows,
  renderListRow,
  getRowId,
  selectedIds,
  onToggleId,
  rowGap,
  group,
  density,
  pinned,
  testID,
  emptyState,
}: ListBodyProps<T>): React.JSX.Element {
  if (rows.length === 0) return <Box mt={1.5}>{emptyState}</Box>;
  const testId = testID ? `${testID}-list` : "data-views-list";
  const selectionFor = (id: string | number): DataViewCardSelection => ({
    selected: selectedIds.has(id),
    onToggleSelect: onToggleId && (() => onToggleId(id)),
    scale: 1,
  });
  if (group) {
    return (
      <Box mt={1.5}>
        <ListCardGroup
          cells={group.cells}
          metaColumns={group.metaColumns}
          rails={group.rails}
          // A gutter the list cannot use (nothing to select) takes no track.
          reserveGutters={onToggleId ? group.reserveGutters : false}
          density={density}
          gap={rowGap}
          testID={testId}
        >
          {rows.map((row) => {
            const id = getRowId(row);
            return (
              <React.Fragment key={id}>
                {row === pinned?.row ? <PinnedLabel label={pinned.label} testID={`${testId}-pinned-label`} /> : null}
                {renderListRow(row, selectionFor(id))}
              </React.Fragment>
            );
          })}
        </ListCardGroup>
      </Box>
    );
  }
  return (
    <Box mt={1.5} gap={rowGap} testID={testId}>
      {rows.map((row) => {
        const id = getRowId(row);
        return (
          <PinnedSlot key={id} pinned={row === pinned?.row} label={pinned?.label} testID={`${testId}-slot-${id}`}>
            {renderListRow(row, selectionFor(id))}
          </PinnedSlot>
        );
      })}
    </Box>
  );
}

export interface GridMainProps<T extends Record<string, unknown>> {
  c: DataViewsController<T>;
  getRowId: (row: T) => string | number;
  renderCard?: (row: T, selection: DataViewCardSelection) => React.ReactNode;
  renderListRow?: (row: T, selection: DataViewCardSelection) => React.ReactNode;
  listGroup?: ListGroupConfig<T>;
  board?: BoardConfig<T>;
  rowDetail?: DataViewRowDetail<T>;
  selectable: boolean;
  testID?: string;
  emptyState?: React.ReactNode;
  testIdPrefix: string;
  stickyHead?: boolean;
  pinnedRowLabel?: string;
}

/** The select-all strip over a body with no header row, when the table is selectable. */
function Headerless<T extends Record<string, unknown>>({
  c,
  getRowId,
  selectable,
  testIdPrefix,
  children,
}: {
  c: DataViewsController<T>;
  getRowId: (row: T) => string | number;
  selectable: boolean;
  testIdPrefix: string;
  children: React.ReactNode;
}): React.JSX.Element {
  if (!selectable) return <>{children}</>;
  return (
    <>
      <SelectAllStrip
        rows={c.matched}
        getRowId={getRowId}
        selectedIds={c.selectedIds}
        onChange={(next) => c.setSelectedIds(next)}
        testIdPrefix={testIdPrefix}
      />
      {children}
    </>
  );
}

/** The list, board or cards the layout asks for and the host can draw; null for the table. */
function headerlessBody<T extends Record<string, unknown>>(
  props: GridMainProps<T>,
  { layout, zoom, density }: ReturnType<typeof useDataViewsLayout>,
): React.ReactNode | null {
  const { c, getRowId, renderCard, renderListRow, listGroup, board, selectable, testID, emptyState } = props;
  const pinned = pinnedMarkOf(c.pinnedRow, props.pinnedRowLabel);
  const onToggleId = selectable ? c.toggleId : undefined;
  if (layout === "list" && renderListRow) {
    return (
      <ListBody
        rows={c.matched}
        renderListRow={renderListRow}
        getRowId={getRowId}
        selectedIds={c.selectedIds}
        onToggleId={onToggleId}
        rowGap={DENSITY_ROW_PADDING[density]}
        group={listGroup}
        density={density}
        pinned={pinned}
        testID={testID}
        emptyState={emptyState}
      />
    );
  }
  if (layout === "board" && board && renderCard) {
    return (
      <DataViewsBoard
        rows={c.matched}
        board={board}
        getRowId={getRowId}
        renderCard={renderCard}
        selectedIds={c.selectedIds}
        onToggleId={onToggleId}
        cardScale={DENSITY_BOARD_SCALE[density]}
        pinned={pinned}
        testID={testID}
      />
    );
  }
  if (layout === "cards" && renderCard) {
    return (
      <CardBody
        rows={c.matched}
        renderCard={renderCard}
        getRowId={getRowId}
        selectedIds={c.selectedIds}
        onToggleId={onToggleId}
        targetCardWidth={cardTargetWidthFor(zoom, density)}
        cardScale={cardScaleForZoom(zoom)}
        pinned={pinned}
        testID={testID}
        emptyState={emptyState}
      />
    );
  }
  return null;
}

/** The body for the current layout: a headerless one under the select-all strip, else the table. */
export function GridMain<T extends Record<string, unknown>>(props: GridMainProps<T>): React.JSX.Element {
  const { c, getRowId, selectable, testID, emptyState, testIdPrefix } = props;
  const layoutState = useDataViewsLayout();
  const body = headerlessBody(props, layoutState);
  if (body) {
    return (
      <Headerless c={c} getRowId={getRowId} selectable={selectable} testIdPrefix={testIdPrefix}>
        {body}
      </Headerless>
    );
  }
  return (
    <GridBody
      rows={c.matched}
      columns={c.gridColumns}
      getRowId={getRowId}
      selectedIds={[...c.selectedIds]}
      onChangeSelected={(ids) => c.setSelectedIds(new Set(ids))}
      selectable={selectable}
      sortBy={c.state.sortBy}
      onChangeSortBy={(next: GridSort[]) => c.patch({ sortBy: next })}
      sortMode={c.serverMode ? "server" : "client"}
      rowDetail={props.rowDetail}
      testID={testID}
      emptyState={emptyState}
      stickyHead={props.stickyHead}
      pinnedRowId={c.pinnedRow === undefined ? null : getRowId(c.pinnedRow)}
      pinnedRowLabel={props.pinnedRowLabel}
    />
  );
}
(GridMain as InlineLevel).inlineLevel = false;
