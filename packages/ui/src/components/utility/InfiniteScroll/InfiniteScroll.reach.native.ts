import { useCallback, useRef } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

/** Where the scroll view stands along its axis: how far it is scrolled, how much it shows, how long its content is. */
export interface ScrollExtent {
  offset: number;
  viewport: number;
  content: number;
}

/**
 * Whether the end is within `reach` dp. Until both the view and its content
 * are measured (either is 0) it answers no: the two arrive in either order on
 * a device, and the view alone would read as an empty list. Content shorter
 * than the view answers yes, as the web's observer does for a sentinel already
 * on screen (the tail is never 0 long, so an empty list still measures).
 */
export const isNearEnd = ({ offset, viewport, content }: ScrollExtent, reach: number): boolean =>
  viewport > 0 && content > 0 && content - (offset + viewport) <= reach;

interface ReachArgs {
  horizontal: boolean;
  /** How close to the end, in dp, counts as reached. */
  reach: number;
  /** Test mode: the host triggers loads itself, so the scroll is not watched. */
  off: boolean;
  /** Called on each measurement or scroll that finds the end within reach. */
  onReach: () => void;
}

/**
 * The native stand-in for the web's sentinel observer: the scroll view reports
 * its size, its content's size and every scroll, and each report that finds
 * the end within reach calls `onReach`. Both `default` and `reverse` end at the
 * bottom (the tail is drawn there in both); `horizontal` ends at the right.
 *
 * It answers reports, never renders: a page that resolves while the scroll
 * still stands at the end asks for nothing until the taller content is
 * measured or the user scrolls. A `near` state read by an effect re-ran when
 * `loading` turned false and, still holding the measure taken before the page
 * arrived, asked for a second page (round 1, R1-ui-1).
 */
export const useEndReach = ({ horizontal, reach, off, onReach }: ReachArgs) => {
  const extent = useRef<ScrollExtent>({ offset: 0, viewport: 0, content: 0 });

  const update = useCallback(
    (next: Partial<ScrollExtent>) => {
      extent.current = { ...extent.current, ...next };
      if (!off && isNearEnd(extent.current, reach)) onReach();
    },
    [off, reach, onReach],
  );

  const onLayout = useCallback(
    ({ nativeEvent: { layout } }: LayoutChangeEvent) =>
      update({ viewport: horizontal ? layout.width : layout.height }),
    [horizontal, update],
  );

  const onContentSizeChange = useCallback(
    (width: number, height: number) => update({ content: horizontal ? width : height }),
    [horizontal, update],
  );

  const onScroll = useCallback(
    ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
      update(
        horizontal
          ? {
              offset: contentOffset.x,
              content: contentSize.width,
              viewport: layoutMeasurement.width,
            }
          : {
              offset: contentOffset.y,
              content: contentSize.height,
              viewport: layoutMeasurement.height,
            },
      );
    },
    [horizontal, update],
  );

  return { onLayout, onContentSizeChange, onScroll };
};
