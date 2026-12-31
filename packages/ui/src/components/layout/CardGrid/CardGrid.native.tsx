import * as React from "react";
import { Platform, ScrollView, View, type ViewStyle } from "react-native";

import {
  GRID,
  defaultMaxCardWidth,
  fixedColumns,
  fluidColumns,
  scrollCardWidth,
  type CardColumns,
  type ScrollFit,
} from "./CardGrid.metrics";
import type { CardGridProps } from "./CardGrid.types.native";
import { EN_US_CARD_GRID_LABELS } from '../../../copy/en-US.card-grid';
import { flatChildren, type FlatChild } from "../../../platform/flat-children";
import { GridCell } from "../../../platform/grid-cell.native";
import { useUiTheme } from "../../../provider/use-ui-theme.native";
import { useMeasure } from "../WidthQuery/useMeasure.native";
import type { InlineLevel } from '../../../platform/inline-level';

interface LayoutProps {
  cells: FlatChild[];
  cardWidth: number;
  /** The type scale: the web draws every length here through `rem`. */
  scale: number;
  /** Between cards, in design px. */
  gapPx: number;
  testID?: string;
}

/** How much wider than its box the wrapping row is, so a measure rounded up cannot wrap a full row early. */
const WRAP_SLACK = 1;

/**
 * `fixed` and `fluid`: a wrapping row, its columns worked out from the measured
 * width. Until the first measure the cards sit at `cardWidth`, which is already
 * right for a `fixed` one.
 */
function WrappingGrid({ cells, cardWidth, scale, gapPx, testID, columnsFor }: LayoutProps & { columnsFor: typeof fixedColumns }): React.JSX.Element {
  const { width, onLayout } = useMeasure<View>();
  const gap = gapPx * scale;
  const card = cardWidth * scale;
  const columns: CardColumns = width === null ? { cardWidth: card, columnGap: gap, inset: 0 } : columnsFor(width, card, gap);
  // From the first column's start to the last one's end, which is not all of the row: `fixed` leaves some at each side.
  const openWidth = width === null ? "100%" : Math.max(columns.cardWidth, width - 2 * columns.inset);
  const row: ViewStyle = {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: columns.columnGap,
    rowGap: gap,
    paddingLeft: columns.inset,
    marginRight: -WRAP_SLACK,
  };
  return (
    <View testID={testID} onLayout={onLayout} style={{ paddingBottom: GRID.paddingBottomPx * scale }}>
      <View style={row}>
        {cells.map(({ key, child }) => (
          <GridCell key={key} width={columns.cardWidth} openWidth={openWidth} fills>
            {child}
          </GridCell>
        ))}
      </View>
    </View>
  );
}

interface ScrollingRowProps extends LayoutProps, Pick<ScrollFit, "visibleCards"> {
  maxCardWidth?: number;
  hideScrollbar?: boolean;
  label?: string;
}

/** A browser stops on a row that scrolls when nothing in it takes focus, and says these there. A device never stops on it. */
const rowA11y = (label: string | undefined) => (Platform.OS === "web" ? { role: "group" as const, "aria-label": label } : null);

/** Under `pagingEnabled` react-native-web puts a box around each child: that box is as tall as the row, and the cell fills it. */
const railCell = (): ViewStyle | undefined => (Platform.OS === "web" ? { flexGrow: 1 } : undefined);

/**
 * `scroll`: a horizontal rail that settles on a card's start. A device snaps by
 * the interval between two cards; react-native-web has no interval and snaps to
 * each child's start under `pagingEnabled`, the web's own CSS.
 */
function ScrollingRow({ cells, cardWidth, scale, gapPx, testID, maxCardWidth, visibleCards, hideScrollbar, label }: ScrollingRowProps): React.JSX.Element {
  const { width, onLayout } = useMeasure<View>();
  const maxPx = maxCardWidth ?? defaultMaxCardWidth(cardWidth);
  const gap = gapPx * scale;
  const track = width === null ? cardWidth * scale : scrollCardWidth(width, cells.length, maxPx, scale, { visibleCards, gapPx });
  return (
    <ScrollView
      {...rowA11y(label)}
      horizontal
      testID={testID}
      onLayout={onLayout}
      pagingEnabled={Platform.OS === "web"}
      snapToInterval={track + gap}
      snapToAlignment="start"
      decelerationRate="fast"
      showsHorizontalScrollIndicator={hideScrollbar ? false : undefined}
      style={{ flexGrow: 0 }}
      contentContainerStyle={{ columnGap: gap, paddingBottom: GRID.paddingBottomPx * scale }}
    >
      {cells.map(({ key, child }) => (
        <GridCell key={key} width={track} style={railCell()} fills stacks>
          {child}
        </GridCell>
      ))}
    </ScrollView>
  );
}

/**
 * The native `CardGrid`: the web's three variants, laid out from the width the
 * grid itself measured (`onLayout`), since a device has no CSS grid.
 */
export function CardGrid({
  cardWidth,
  maxCardWidth,
  variant = "fixed",
  visibleCards,
  gapPx = GRID.gapPx,
  hideScrollbar,
  gridTestId,
  scrollLabel = EN_US_CARD_GRID_LABELS?.scroll,
  children,
}: CardGridProps): React.JSX.Element {
  const { factor: scale } = useUiTheme().density;
  const shared = { cells: flatChildren(children), cardWidth, scale, gapPx, testID: gridTestId };
  if (variant === "scroll") return <ScrollingRow {...shared} maxCardWidth={maxCardWidth} visibleCards={visibleCards} hideScrollbar={hideScrollbar} label={scrollLabel} />;
  return <WrappingGrid {...shared} columnsFor={variant === "fluid" ? fluidColumns : fixedColumns} />;
}

(CardGrid as InlineLevel).inlineLevel = false;
