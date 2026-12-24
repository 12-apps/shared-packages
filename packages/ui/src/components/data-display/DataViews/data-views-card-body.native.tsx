import * as React from "react";
import type { LayoutChangeEvent } from "react-native";

import { Box } from "../../layout/Box/index.native";
import type { InlineLevel } from "../../../platform/inline-level";

import { cardGridColumns } from "./data-views-grid-helpers.native";
import { PinnedSlot, type PinnedMark } from "./data-views-pinned-slot.native";
import type { DataViewCardSelection } from "./data-views-types.base";

/** The gap between cards, in spacing units: fixed, never scaled by the zoom (as on the web). */
const CARD_GAP = 1.5;

export interface CardBodyProps<T extends Record<string, unknown>> {
  rows: T[];
  renderCard: (row: T, selection: DataViewCardSelection) => React.ReactNode;
  getRowId: (row: T) => string | number;
  selectedIds: Set<string | number>;
  /** Absent on a grid that is not selectable: the card is handed no toggle. */
  onToggleId?: (id: string | number) => void;
  /** The width each card asks for; the measured width turns it into a column count. */
  targetCardWidth: number;
  /** Content scale handed to each card, from the zoom slider. */
  cardScale: number;
  /** The pinned row and its label: that card is marked and labelled. */
  pinned?: PinnedMark<T>;
  testID?: string;
  emptyState?: React.ReactNode;
}

/**
 * The "Grade" layout, native: the rows as a grid of entity-supplied cards,
 * each handed its selection state, as `data-views-card-body.tsx` does. The web's
 * `auto-fill` has no native twin, so the column count comes from the body's
 * own measured width (`cardGridColumns`); one column until it is measured.
 */
export function CardBody<T extends Record<string, unknown>>({
  rows,
  renderCard,
  getRowId,
  selectedIds,
  onToggleId,
  targetCardWidth,
  cardScale,
  pinned,
  testID,
  emptyState,
}: CardBodyProps<T>): React.JSX.Element {
  const [width, setWidth] = React.useState(0);
  if (rows.length === 0) return <Box mt={CARD_GAP}>{emptyState}</Box>;
  return (
    <Box
      mt={CARD_GAP}
      gap={CARD_GAP}
      columns={cardGridColumns(width, targetCardWidth, CARD_GAP * 8)}
      onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
      testID={testID ? `${testID}-cards` : "data-views-cards"}
    >
      {rows.map((row) => {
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
      })}
    </Box>
  );
}
(CardBody as InlineLevel).inlineLevel = false;
