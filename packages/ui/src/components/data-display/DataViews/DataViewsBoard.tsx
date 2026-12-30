"use client";

import { useTheme, type Theme } from "@mui/material/styles/index.js";

import { useDataViewsCopy } from "./data-views-copy-context";
import { PinnedSlot, type PinnedMark } from "./data-views-pinned-slot";
import { Box } from "../../../mui/Box";
import { Text } from "../../typography/Text";

import type { DataViewCardSelection } from "./data-views-types";
import { rem } from "../../../tokens/relative";
import {
  boardColumnWidth,
  groupRows,
  sumOf,
  type BoardConfig,
  type ResolvedColumn,
} from "./data-views-board.core";
import { ownWords } from "../../../platform/words-around";

export { groupRows, type BoardConfig, type BoardGroup } from "./data-views-board.core";

/** Map a `tone` hint onto a theme colour, defaulting for anything unrecognised. */
function toneColor(tone: string | undefined): string {
  const known = ["primary", "secondary", "success", "warning", "error", "info"];
  return tone && known.includes(tone) ? `${tone}.main` : "divider";
}

/**
 * A column's heading: the label, the page count and the optional sum.
 *
 * The count is labelled "nesta página" EVERYWHERE it appears, including in its
 * accessible name. The scope tabs above the board show whole-query totals from
 * the server; an unlabelled column count would contradict them the moment there
 * is a second page, and the reader has no way to tell which number to believe.
 */
function BoardColumnHeader({
  label,
  count,
  sum,
  testId,
}: {
  label: string;
  count: number;
  /** The formatted total, or null when the board sums nothing. */
  sum: string | null;
  testId: string;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 0.25 }}>
      <Box sx={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 1 }}>
        <Text variant="caption" as="span">
          <Box component="span" sx={{ fontWeight: 600 }}>
            {label}
          </Box>
        </Text>
        <Text variant="caption" as="span">
          <Box
            component="span"
            data-testid={`${testId}-count`}
            aria-label={copy.board.countOnPage(label, count)}
            sx={{ color: "text.secondary", whiteSpace: "nowrap" }}
          >
            {copy.board.onThisPage(count)}
          </Box>
        </Text>
      </Box>
      {sum !== null && (
        <Text variant="caption" as="span">
          <Box
            component="span"
            data-testid={`${testId}-sum`}
            aria-label={copy.board.pageSum(sum)}
            sx={{ color: "text.secondary" }}
          >
            {sum}
          </Box>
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
  /** The pinned row and its label (FUT-4745). */
  pinned?: PinnedMark<T>;
  /** The column's width as CSS, already through the type scale. */
  width: string;
  testId: string;
}

/** One column: its header over a vertical stack of the entity's own cards. */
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
      data-testid={testId}
      sx={{
        flex: `0 0 ${width}`,
        minWidth: width,
        display: "flex",
        flexDirection: "column",
        gap: 1,
        borderTop: (theme: Theme) => `${rem(theme, 3)} solid`,
        borderStyle: "solid",
        borderColor: toneColor(column.tone),
        borderRadius: 1,
        bgcolor: "action.hover",
        p: 1,
      }}
    >
      <BoardColumnHeader
        label={column.label}
        count={column.rows.length}
        sum={total === null ? null : String(board.formatSum ? board.formatSum(total) : total)}
        testId={testId}
      />
      {column.rows.length === 0 ? (
        <Text variant="caption" as="p">
          <Box component="span" data-testid={`${testId}-empty`} sx={{ color: "text.disabled" }}>
            {copy.board.emptyColumn}
          </Box>
        </Text>
      ) : (
        column.rows.map((row) => {
          const id = getRowId(row);
          return (
            <PinnedSlot key={id} pinned={row === pinned?.row} label={pinned?.label}>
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

interface DataViewsBoardProps<T extends Record<string, unknown>> {
  /** The LOADED page, verbatim. The board never filters, sorts or paginates. */
  rows: T[];
  board: BoardConfig<T>;
  getRowId: (row: T) => string | number;
  renderCard: (row: T, selection: DataViewCardSelection) => React.ReactNode;
  selectedIds: Set<string | number>;
  /** Absent on a grid that is not selectable: cards get no toggle, so no checkbox. */
  onToggleId?: (id: string | number) => void;
  /** Card size multiplier from the toolbar zoom slider — the same knob as cards. */
  cardScale: number;
  /** The pinned row and its label (FUT-4745): first in its column, marked and labelled. */
  pinned?: PinnedMark<T>;
  dataTestId?: string;
}

/**
 * The board's column width: 240 design px at scale 1, which the zoom slider
 * multiplies, and never narrower than 220 however far the zoom is wound down
 * (touch targets) — through the type scale.
 */
const columnWidth = (theme: Theme, cardScale: number): string => rem(theme, boardColumnWidth(cardScale));

/**
 * The BOARD layout: the loaded page distributed into columns of the entity's own
 * card. A rendering, not a second source of truth — switching to it emits no
 * query, and it shows exactly the rows the table showed.
 *
 * The board scrolls HORIZONTALLY inside its own box rather than letting the page
 * scroll sideways, and its columns keep a usable width at every zoom, so a phone
 * gets a real board instead of six unreadable slivers.
 *
 * Cards are not draggable between columns. Dragging a payment from Recusado to
 * Pago is a domain transition with side effects, not a re-render: it needs the
 * allowed-transition set from the state machine plus a confirmation, and
 * `RowAction.isVisible` is the existing per-row guard to reuse when that lands.
 */
export function DataViewsBoard<T extends Record<string, unknown>>({
  rows,
  board,
  getRowId,
  renderCard,
  selectedIds,
  onToggleId,
  cardScale,
  pinned,
  dataTestId,
}: DataViewsBoardProps<T>): React.JSX.Element {
  const copy = useDataViewsCopy();
  const theme = useTheme();
  const columns = groupRows(rows, board);
  const width = columnWidth(theme, cardScale);
  const testId = dataTestId ? `${dataTestId}-board` : "data-views-board";
  return ownWords(
    <Box sx={{ mt: 1.5 }}>
      <Text variant="caption" as="p">
        <Box component="span" data-testid={`${testId}-scale-note`} sx={{ color: "text.secondary" }}>
          {copy.board.pageScopeNote}
        </Box>
      </Text>
      <Box
        data-testid={testId}
        sx={{
          mt: 1,
          display: "flex",
          alignItems: "flex-start",
          gap: 1.5,
          // The BOARD scrolls, not the page: without `maxWidth` the flex row
          // widens its parent and the whole document scrolls sideways.
          maxWidth: "100%",
          overflowX: "auto",
          pb: 1,
        }}
      >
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
    </Box>
  );
}
