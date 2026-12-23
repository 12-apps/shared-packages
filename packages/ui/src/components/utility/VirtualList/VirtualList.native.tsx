import * as React from 'react';
import {
  FlatList,
  View,
  useWindowDimensions,
  type DimensionValue,
  type LayoutChangeEvent,
  type ListRenderItemInfo,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ViewStyle,
} from 'react-native';

import { isFractionCap } from '../AspectRatio/AspectRatio.base';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId } from '../../../platform/test-id';

import {
  DEFAULT_OVERSCAN,
  designHeights,
  gridDesignWidth,
  shareColumnWidth,
  type VirtualListItem,
} from './VirtualList.base';
import type { VirtualGridProps, VirtualListProps } from './VirtualList.types.native';

/** How often `onScroll` fires while the finger moves, in ms: once a frame. */
const SCROLL_THROTTLE_MS = 16;
const PERCENT = /^\d+(?:\.\d+)?%$/;
const PX = /^(\d+(?:\.\d+)?)px$/;

/**
 * The `width` prop as React Native takes it, with the web's reading: a number
 * of 1 or less (not 0) is a fraction of the parent, a larger one design px
 * through the font scale, a `%` string as given and a `px` string as its
 * number. Any other CSS length has no equivalent and leaves the list to fill
 * its parent (`NATIVE-NOTES.md`).
 */
export function nativeWidth(width: number | string, fontScale: number): DimensionValue | undefined {
  if (typeof width === 'number') return isFractionCap(width) ? `${width * 100}%` : width * fontScale;
  if (PERCENT.test(width)) return width as `${number}%`;
  const px = PX.exec(width);
  return px ? Number(px[1]) : undefined;
}

/**
 * `overscan` in `FlatList`'s own terms. The first render draws the rows that
 * start inside the viewport plus `overscan`; after that `FlatList` keeps a
 * window measured in viewport lengths, so `overscan` rows of the average
 * height on each side become that many viewports, rounded up.
 */
export function windowFor(
  viewport: number,
  rowsInView: number,
  averageRow: number,
  overscan: number,
): { initialNumToRender: number; maxToRenderPerBatch: number; windowSize: number } {
  const edge = viewport > 0 ? Math.ceil((Math.max(0, overscan) * averageRow) / viewport) : 0;
  const first = Math.max(1, rowsInView + Math.max(0, overscan));
  return { initialNumToRender: first, maxToRenderPerBatch: first, windowSize: 1 + 2 * edge };
}

/** How many rows start inside a viewport `viewport` tall, given each row's offset. */
function rowsStartingIn(count: number, viewport: number, offset: (index: number) => number): number {
  let rows = 0;
  while (rows < count && offset(rows) < viewport) rows += 1;
  return rows;
}

const keyOf = (item: VirtualListItem): string => String(item.id);

/**
 * The native `VirtualList`, on React Native's own virtualization (`FlatList`).
 * Heights are design px through the device font scale, the counterpart of the
 * web's type scale. Each row's offset comes from running sums of the heights
 * (`designHeights`), so `FlatList` never has to measure a row to place it.
 */
export function VirtualList(props: VirtualListProps): React.JSX.Element {
  const {
    items,
    variant = 'fixed',
    height,
    width = '100%',
    itemHeight,
    estimatedItemHeight,
    overscan = DEFAULT_OVERSCAN,
    renderItem,
    onScroll,
    style,
    'aria-label': ariaLabel,
  } = props;
  const { fontScale } = useWindowDimensions();
  const design = React.useMemo(
    () => designHeights(items, variant, itemHeight, estimatedItemHeight),
    [items, variant, itemHeight, estimatedItemHeight],
  );

  const getItemLayout = React.useCallback(
    (_data: ArrayLike<VirtualListItem> | null | undefined, index: number) => ({
      length: design.size(index) * fontScale,
      offset: design.offset(index) * fontScale,
      index,
    }),
    [design, fontScale],
  );

  const drawRow = React.useCallback(
    ({ item, index }: ListRenderItemInfo<VirtualListItem>) => (
      <>{renderItem({ item, index, style: { width: '100%', height: design.size(index) * fontScale } })}</>
    ),
    [renderItem, design, fontScale],
  );

  const handleScroll = React.useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => onScroll?.(event.nativeEvent.contentOffset.y),
    [onScroll],
  );

  const average = items.length > 0 ? design.total / items.length : design.size(0);
  const windowing = windowFor(height, rowsStartingIn(items.length, height, design.offset), average, overscan);

  return (
    <FlatList
      data={items}
      keyExtractor={keyOf}
      renderItem={drawRow}
      getItemLayout={getItemLayout}
      {...windowing}
      onScroll={handleScroll}
      scrollEventThrottle={SCROLL_THROTTLE_MS}
      role="list"
      aria-label={ariaLabel}
      testID={resolveTestId(props)}
      style={[{ height: height * fontScale, width: nativeWidth(width, fontScale) }, style]}
    />
  );
}

/**
 * The grid's cells: their size in px, the row layout `FlatList` skips measuring
 * with, and the cell renderer. An unset `columnWidth` is shared out of the
 * measured width, or before the first layout out of a design-px `width`.
 */
function useGridCells(props: VirtualGridProps, fontScale: number) {
  const { items, width = '100%', columnCount, rowHeight, columnWidth, gap = 0, renderItem } = props;
  const [measured, setMeasured] = React.useState<number | null>(null);

  const rowPx = rowHeight * fontScale;
  const gapPx = gap * fontScale;
  const rowCount = Math.ceil(items.length / columnCount);
  const designWidth = gridDesignWidth(typeof width === 'number' && width > 1 ? width : undefined);
  const columnPx = columnWidth
    ? columnWidth * fontScale
    : shareColumnWidth(measured ?? designWidth * fontScale, columnCount, gapPx);

  const getItemLayout = React.useCallback(
    (_data: ArrayLike<VirtualListItem> | null | undefined, row: number) => ({
      length: row < rowCount - 1 ? rowPx + gapPx : rowPx,
      offset: row * (rowPx + gapPx),
      index: row,
    }),
    [rowCount, rowPx, gapPx],
  );

  const drawCell = React.useCallback(
    ({ item, index }: ListRenderItemInfo<VirtualListItem>) => (
      <>
        {renderItem({
          item,
          index,
          columnIndex: index % columnCount,
          rowIndex: Math.floor(index / columnCount),
          style: { width: columnPx, height: rowPx },
        })}
      </>
    ),
    [renderItem, columnCount, columnPx, rowPx],
  );

  const handleLayout = React.useCallback((event: LayoutChangeEvent) => {
    setMeasured(event.nativeEvent.layout.width);
  }, []);

  return { rowCount, rowPx, gapPx, getItemLayout, drawCell, handleLayout };
}

/**
 * The native `VirtualGrid`: `FlatList` with `columnCount` columns. `gap` is the
 * space between two columns (the row's own gap) and between two rows (a
 * separator of that height). An unset `columnWidth` is shared out of the
 * grid's measured width; before the first layout, out of a design-px `width`
 * or the web's 300 fallback.
 */
export function VirtualGrid(props: VirtualGridProps): React.JSX.Element {
  const {
    items,
    height,
    width = '100%',
    columnCount,
    rowHeight,
    gap = 0,
    overscan = DEFAULT_OVERSCAN,
    onScroll,
    style,
    'aria-label': ariaLabel,
  } = props;
  const { fontScale } = useWindowDimensions();
  const { rowCount, gapPx, getItemLayout, drawCell, handleLayout } = useGridCells(props, fontScale);

  const RowGap = React.useCallback(() => <View style={{ height: gapPx }} />, [gapPx]);

  const handleScroll = React.useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { x, y } = event.nativeEvent.contentOffset;
      onScroll?.(y, x);
    },
    [onScroll],
  );

  const pitch = rowHeight + gap;
  const rowsInView = rowsStartingIn(rowCount, height, (row) => row * pitch);
  const windowing = windowFor(height, rowsInView, pitch, overscan);
  const columnGap: ViewStyle | undefined = columnCount > 1 ? { gap: gapPx } : undefined;

  return (
    <FlatList
      // `numColumns` cannot change on a mounted FlatList: a new count is a new list.
      key={`columns-${columnCount}`}
      data={items}
      numColumns={columnCount}
      columnWrapperStyle={columnGap}
      ItemSeparatorComponent={gapPx > 0 ? RowGap : undefined}
      keyExtractor={keyOf}
      renderItem={drawCell}
      getItemLayout={getItemLayout}
      {...windowing}
      onScroll={handleScroll}
      onLayout={handleLayout}
      scrollEventThrottle={SCROLL_THROTTLE_MS}
      role="grid"
      aria-label={ariaLabel}
      testID={resolveTestId(props)}
      style={[{ height: height * fontScale, width: nativeWidth(width, fontScale) }, style]}
    />
  );
}

// The web draws each as a block `Box`, a line of its own in an inline form.
(VirtualList as InlineLevel).inlineLevel = false;
(VirtualGrid as InlineLevel).inlineLevel = false;
