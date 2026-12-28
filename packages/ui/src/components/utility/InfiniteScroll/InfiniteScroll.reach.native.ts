import { useCallback, useEffect, useRef } from 'react';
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

/** Both the view and its content have been measured. */
const measured = ({ viewport, content }: ScrollExtent): boolean => viewport > 0 && content > 0;

interface Rearm {
  near: boolean;
  scrolled: boolean;
  prepends: boolean;
  content: number;
  spentAt: number;
}

/**
 * Whether a report re-arms a spent reach (ONE REACH, ONE PAGE, below): out of
 * reach, a scroll report always does, a size report only when pages land after
 * the rows; within reach, only a new end after such a page does.
 */
const rearms = ({ near, scrolled, prepends, content, spentAt }: Rearm): boolean =>
  near ? !prepends && content !== spentAt : scrolled || !prepends;

interface ReachArgs {
  horizontal: boolean;
  /** `reverse`: each page lands before the rows on screen, not after them. */
  prepends: boolean;
  /** How close to the end, in dp, counts as reached. */
  reach: number;
  /** Test mode: the host triggers loads itself, so the scroll is not watched. */
  off: boolean;
  /** The host shows an error: the page asked for did not land. */
  failed: boolean;
  /** Called when a report finds the end within reach and the reach is armed; answers whether it asked for a page. */
  onReach: () => boolean;
}

/**
 * The native stand-in for the web's sentinel observer: the scroll view reports
 * its size, its content's size and every scroll. Both `default` and `reverse`
 * end at the bottom (the tail is drawn there in both); `horizontal` ends at the
 * right.
 *
 * ONE REACH, ONE PAGE. A report that finds the end within reach asks once, and
 * the reach is spent until the end it reached is gone: the user scrolled out of
 * reach, or, after `default` and `horizontal` pages, which land after the rows
 * on screen, the content is no longer as long as when it asked (a new end, even
 * when a jump reaches it before its size is reported). Only content whose end
 * no scroll can take out of reach (no longer than the view and the threshold)
 * asks on every report, until it is longer: it could never be reached again
 * (round 3, R3-ui-2).
 *
 * An error spends nothing: no page landed, so the reach is armed again, and
 * once the host clears the error the view where it stands is read again, as
 * the web's observer answers again (round 3, R3-ui-1).
 *
 * In `reverse` the page lands above the rows on screen, and a browser holds
 * the view at the end (scroll anchoring) by moving the offset after the size
 * report: the end the user stands at is the same one, so neither the longer
 * content nor that report, read with the old offset, re-arms the reach; only a
 * scroll report, whose offset and size are one reading, does (round 2,
 * R2-ui-1).
 *
 * It answers reports, never renders: a `near` state read by an effect re-ran
 * when `loading` turned false and asked for a second page (round 1, R1-ui-1).
 */
export const useEndReach = ({ horizontal, prepends, reach, off, failed, onReach }: ReachArgs) => {
  const extent = useRef<ScrollExtent>({ offset: 0, viewport: 0, content: 0 });
  const armed = useRef(true);
  /** The content length when the reach was spent. */
  const spentAt = useRef(0);

  const update = useCallback(
    (next: Partial<ScrollExtent>, scrolled = false) => {
      extent.current = { ...extent.current, ...next };
      const now = extent.current;
      if (off || !measured(now)) return;
      const near = isNearEnd(now, reach);
      if (rearms({ near, scrolled, prepends, content: now.content, spentAt: spentAt.current })) {
        armed.current = true;
      }
      if (!near) return;
      if ((armed.current || now.content <= now.viewport + reach) && onReach()) {
        armed.current = false;
        spentAt.current = now.content;
      }
    },
    [off, prepends, reach, onReach],
  );

  const failedBefore = useRef(failed);
  useEffect(() => {
    const cleared = failedBefore.current && !failed;
    failedBefore.current = failed;
    if (failed) armed.current = true;
    else if (cleared) update({});
  }, [failed, update]);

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
        true,
      );
    },
    [horizontal, update],
  );

  return { onLayout, onContentSizeChange, onScroll };
};
