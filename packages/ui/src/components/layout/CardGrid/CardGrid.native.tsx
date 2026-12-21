import * as React from "react";
import { Platform, ScrollView, View, type ViewStyle } from "react-native";

import type { CardGridBaseProps } from "./CardGrid.base";
import {
  GRID,
  defaultMaxCardWidth,
  fixedColumns,
  fluidColumns,
  scrollCardWidth,
  type CardColumns,
} from "./CardGrid.metrics";
import { useUiTheme } from "../../../provider/use-ui-theme.native";
import { useMeasure } from "../WidthQuery/useMeasure.native";

interface Cell {
  key: string;
  card: React.ReactNode;
}

/** The cards, one cell each. A fragment's cards are the grid's own, as they are for CSS grid. */
function cellsOf(children: React.ReactNode, prefix = ""): Cell[] {
  return React.Children.toArray(children).flatMap((card, index) => {
    const key = `${prefix}${React.isValidElement(card) && card.key !== null ? card.key : index}`;
    return React.isValidElement<{ children?: React.ReactNode }>(card) && card.type === React.Fragment
      ? cellsOf(card.props.children, `${key}/`)
      : [{ key, card }];
  });
}

interface LayoutProps {
  cells: Cell[];
  cardWidth: number;
  /** The type scale: the web draws every length here through `rem`. */
  scale: number;
  testID?: string;
}

/** How much wider than its box the wrapping row is, so a measure rounded up cannot wrap a full row early. */
const WRAP_SLACK = 1;

/**
 * `fixed` and `fluid`: a wrapping row, its columns worked out from the measured
 * width. Until the first measure the cards sit at `cardWidth`, which is already
 * right for a `fixed` one.
 */
function WrappingGrid({ cells, cardWidth, scale, testID, columnsFor }: LayoutProps & { columnsFor: typeof fixedColumns }): React.JSX.Element {
  const { width, onLayout } = useMeasure<View>();
  const gap = GRID.gapPx * scale;
  const card = cardWidth * scale;
  const columns: CardColumns = width === null ? { cardWidth: card, columnGap: gap, inset: 0 } : columnsFor(width, card, gap);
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
        {cells.map(({ key, card: child }) => (
          <View key={key} style={{ width: columns.cardWidth, flexShrink: 0 }}>
            {child}
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * `scroll`: a horizontal rail that settles on a card's start. A device snaps by
 * the interval between two cards; react-native-web has no interval and snaps to
 * each child's start under `pagingEnabled`, the web's own CSS.
 */
function ScrollingRow({ cells, cardWidth, scale, testID, maxCardWidth }: LayoutProps & { maxCardWidth?: number }): React.JSX.Element {
  const { width, onLayout } = useMeasure<View>();
  const maxPx = maxCardWidth ?? defaultMaxCardWidth(cardWidth);
  const gap = GRID.gapPx * scale;
  const track = width === null ? cardWidth * scale : scrollCardWidth(width, cells.length, maxPx, scale);
  return (
    <ScrollView
      horizontal
      testID={testID}
      onLayout={onLayout}
      pagingEnabled={Platform.OS === "web"}
      snapToInterval={track + gap}
      snapToAlignment="start"
      decelerationRate="fast"
      style={{ flexGrow: 0 }}
      contentContainerStyle={{ columnGap: gap, paddingBottom: GRID.paddingBottomPx * scale }}
    >
      {cells.map(({ key, card }) => (
        <View key={key} style={{ width: track }}>
          {card}
        </View>
      ))}
    </ScrollView>
  );
}

/**
 * The native `CardGrid`: the web's three variants, laid out from the width the
 * grid itself measured (`onLayout`), since a device has no CSS grid.
 */
export function CardGrid({ cardWidth, maxCardWidth, variant = "fixed", gridTestId, children }: CardGridBaseProps): React.JSX.Element {
  const { factor: scale } = useUiTheme().density;
  const shared = { cells: cellsOf(children), cardWidth, scale, testID: gridTestId };
  if (variant === "scroll") return <ScrollingRow {...shared} maxCardWidth={maxCardWidth} />;
  return <WrappingGrid {...shared} columnsFor={variant === "fluid" ? fluidColumns : fixedColumns} />;
}
