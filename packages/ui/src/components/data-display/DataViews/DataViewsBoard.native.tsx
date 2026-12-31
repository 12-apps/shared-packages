/**
 * The BOARD layout on the native renderer, as the web's (`DataViewsBoard.tsx`):
 * the loaded page distributed into columns of the entity's own card, in the
 * host's declared order, with a catch-all column for undeclared states. The
 * placement, the sums and the column width come from `data-views-board.core.ts`,
 * the one implementation both renderers use. The row of columns scrolls
 * sideways in a `ScrollView`, the web's `overflowX: auto`.
 */
import type React from "react";
import { ScrollView } from "react-native";

import type { InlineLevel } from "../../../platform/inline-level";
import type { UiPaletteKey } from "../../../tokens/theme";
import { Box } from "../../layout/Box/Box.native";
import { Text } from "../../typography/Text/Text.native";

import {
  boardColumnWidth,
  groupRows,
  sumOf,
  type BoardConfig,
  type ResolvedColumn,
} from "./data-views-board.core";
import { useDataViewsCopy } from "./data-views-copy-context";
import { PinnedSlot, type PinnedMark } from "./data-views-pinned-slot.native";
import type { DataViewCardSelection } from "./data-views-types.base";
import { ownWords } from "../../../platform/words-around";

/**
 * A `tone` hint onto a palette slot for the column's border, the divider for
 * anything unrecognised. The web's `error` is the palette's `danger` here.
 */
const TONES: Record<string, UiPaletteKey> = {
  primary: "primary",
  secondary: "secondary",
  success: "success",
  warning: "warning",
  error: "danger",
  info: "info",
};

export const boardTone = (tone: string | undefined): UiPaletteKey | "divider" =>
  (tone !== undefined && TONES[tone]) || "divider";

/** A column's heading: the label, the page count ("nesta página") and the optional sum. */
function BoardColumnHeader({
  label,
  count,
  sum,
  testId,
}: {
  label: string;
  count: number;
  sum: string | null;
  testId: string;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  return (
    <Box gap={0.25}>
      <Box direction="row" align="baseline" justify="between" gap={1}>
        {/* A long label wraps in the room left; the count, the number the column exists to show, never shrinks. */}
        <Box flex={1} minWidth={0} testID={`${testId}-label`}>
          <Text variant="caption" weight="semibold">
            {label}
          </Text>
        </Box>
        <Box shrink={0} testID={`${testId}-count-slot`}>
          <Text
            variant="caption"
            color="secondary"
            fade={false}
            noWrap
            testID={`${testId}-count`}
            accessibilityLabel={copy.board.countOnPage(label, count)}
          >
            {copy.board.onThisPage(count)}
          </Text>
        </Box>
      </Box>
      {sum !== null && (
        <Text
          variant="caption"
          color="secondary"
          fade={false}
          testID={`${testId}-sum`}
          accessibilityLabel={copy.board.pageSum(sum)}
        >
          {sum}
        </Text>
      )}
    </Box>
  );
}

interface BoardColumnProps<T extends Record<string, unknown>> {
  column: ResolvedColumn<T>;
  board: BoardConfig<T>;
  getRowId: (row: T) => string | number;
  renderCard: (row: T, selection: DataViewCardSelection) => React.ReactNode;
  selectedIds: Set<string | number>;
  onToggleId?: (id: string | number) => void;
  cardScale: number;
  pinned?: PinnedMark<T>;
  width: number;
  testId: string;
}

function BoardColumn<T extends Record<string, unknown>>({
  column,
  board,
  getRowId,
  renderCard,
  selectedIds,
  onToggleId,
  cardScale,
  pinned,
  width,
  testId,
}: BoardColumnProps<T>): React.JSX.Element {
  const copy = useDataViewsCopy();
  const total = sumOf(column.rows, board.sumBy);
  return (
    <Box
      testID={testId}
      width={width}
      minWidth={width}
      gap={1}
      p={1}
      radius="md"
      bg="hover"
      bordered
      borderWidth={3}
      borderColor={boardTone(column.tone)}
    >
      <BoardColumnHeader
        label={column.label}
        count={column.rows.length}
        sum={total === null ? null : String(board.formatSum ? board.formatSum(total) : total)}
        testId={testId}
      />
      {column.rows.length === 0 ? (
        // `secondary`, not the web's `text.disabled`: disabled ink fails AA on
        // the hover ground, and the line is read, not greyed out.
        <Text variant="caption" color="secondary" fade={false} testID={`${testId}-empty`}>
          {copy.board.emptyColumn}
        </Text>
      ) : (
        column.rows.map((row) => {
          const id = getRowId(row);
          return (
            <PinnedSlot key={id} pinned={row === pinned?.row} label={pinned?.label} testID={`${testId}-slot-${id}`}>
              {renderCard(row, {
                selected: selectedIds.has(id),
                onToggleSelect: onToggleId && (() => onToggleId(id)),
                scale: cardScale,
              })}
            </PinnedSlot>
          );
        })
      )}
    </Box>
  );
}

export interface DataViewsBoardProps<T extends Record<string, unknown>> {
  rows: T[];
  board: BoardConfig<T>;
  getRowId: (row: T) => string | number;
  renderCard: (row: T, selection: DataViewCardSelection) => React.ReactNode;
  selectedIds: Set<string | number>;
  /** Toggle one row's selection; omitted when the table is not selectable. */
  onToggleId?: (id: string | number) => void;
  /** Card size multiplier from the density, as the web's. */
  cardScale: number;
  /** The pinned row and its label: first in its column, marked and labelled. */
  pinned?: PinnedMark<T>;
  testID?: string;
}

export function DataViewsBoard<T extends Record<string, unknown>>({
  rows,
  board,
  getRowId,
  renderCard,
  selectedIds,
  onToggleId,
  cardScale,
  pinned,
  testID,
}: DataViewsBoardProps<T>): React.JSX.Element {
  const copy = useDataViewsCopy();
  const columns = groupRows(rows, board);
  const width = boardColumnWidth(cardScale);
  const testId = testID ? `${testID}-board` : "data-views-board";
  return ownWords(
    <Box mt={1.5}>
      <Text variant="caption" color="secondary" fade={false} testID={`${testId}-scale-note`}>
        {copy.board.pageScopeNote}
      </Text>
      <ScrollView horizontal testID={testId}>
        <Box direction="row" align="start" gap={1.5} mt={1} pb={1}>
          {columns.map((column) => (
            <BoardColumn
              key={column.key}
              column={column}
              board={board}
              getRowId={getRowId}
              renderCard={renderCard}
              selectedIds={selectedIds}
              onToggleId={onToggleId}
              cardScale={cardScale}
              pinned={pinned}
              width={width}
              testId={`${testId}-column-${column.key}`}
            />
          ))}
        </Box>
      </ScrollView>
    </Box>
  );
}
(DataViewsBoard as InlineLevel).inlineLevel = false;
