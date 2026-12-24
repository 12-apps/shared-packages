import * as React from "react";
import { Platform, ScrollView, View, type ViewStyle } from "react-native";

import {
  GRID,
  defaultMaxCardWidth,
  fixedColumns,
  fluidColumns,
  scrollCardWidth,
  type CardColumns,
} from "./CardGrid.metrics";
import type { CardGridProps } from "./CardGrid.types.native";
import { EN_US_UI_LABELS } from "../../../en-US.labels";
import { flatChildren, type FlatChild } from "../../../platform/flat-children";
import { GridCell } from "../../../platform/grid-cell.native";
import { GridCellContext } from "../../../platform/grid-place.native";
import { useUiTheme } from "../../../provider/use-ui-theme.native";
import { useMeasure } from "../WidthQuery/useMeasure.native";
import type { InlineLevel } from '../../../platform/inline-level';

interface LayoutProps {
  cells: FlatChild[];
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
  // The cards of a card grid that is itself a cell of a `SettingGrid` fill their row, as that grid's own do.
  const fills = React.useContext(GridCellContext)?.fills;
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
        {cells.map(({ key, child }) => (
          <GridCell key={key} width={columns.cardWidth} fills={fills}>
            {child}
          </GridCell>
        ))}
      </View>
    </View>
  );
}

interface ScrollingRowProps extends LayoutProps {
  maxCardWidth?: number;
  label?: string;
}

/** A browser stops on a row that scrolls when nothing in it takes focus, and says these there. A device never stops on it. */
const rowA11y = (label: string | undefined) => (Platform.OS === "web" ? { role: "group" as const, "aria-label": label } : null);

/**
 * `scroll`: a horizontal rail that settles on a card's start. A device snaps by
 * the interval between two cards; react-native-web has no interval and snaps to
 * each child's start under `pagingEnabled`, the web's own CSS.
 */
function ScrollingRow({ cells, cardWidth, scale, testID, maxCardWidth, label }: ScrollingRowProps): React.JSX.Element {
  const { width, onLayout } = useMeasure<View>();
  const maxPx = maxCardWidth ?? defaultMaxCardWidth(cardWidth);
  const gap = GRID.gapPx * scale;
  const track = width === null ? cardWidth * scale : scrollCardWidth(width, cells.length, maxPx, scale);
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
      style={{ flexGrow: 0 }}
      contentContainerStyle={{ columnGap: gap, paddingBottom: GRID.paddingBottomPx * scale }}
    >
      {cells.map(({ key, child }) => (
        <View key={key} style={{ width: track }}>
          {child}
        </View>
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
  gridTestId,
  scrollLabel = EN_US_UI_LABELS.cardGrid?.scroll,
  children,
}: CardGridProps): React.JSX.Element {
  const { factor: scale } = useUiTheme().density;
  const shared = { cells: flatChildren(children), cardWidth, scale, testID: gridTestId };
  if (variant === "scroll") return <ScrollingRow {...shared} maxCardWidth={maxCardWidth} label={scrollLabel} />;
  return <WrappingGrid {...shared} columnsFor={variant === "fluid" ? fluidColumns : fixedColumns} />;
}

(CardGrid as InlineLevel).inlineLevel = false;
