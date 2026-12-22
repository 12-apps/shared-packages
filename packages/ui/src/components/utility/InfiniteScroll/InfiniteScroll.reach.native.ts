import { useCallback, useRef, useState } from 'react';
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
}

/**
 * The native stand-in for the web's sentinel observer: the scroll view reports
 * its size, its content's size and every scroll, and the hook answers whether
 * the end is within reach. Both `default` and `reverse` end at the bottom (the
 * tail is drawn there in both); `horizontal` ends at the right.
 */
export const useEndReach = ({ horizontal, reach, off }: ReachArgs) => {
  const extent = useRef<ScrollExtent>({ offset: 0, viewport: 0, content: 0 });
  const [near, setNear] = useState(false);

  const update = useCallback(
    (next: Partial<ScrollExtent>) => {
      extent.current = { ...extent.current, ...next };
      setNear(!off && isNearEnd(extent.current, reach));
    },
    [off, reach],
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

  return { near: !off && near, onLayout, onContentSizeChange, onScroll };
};
