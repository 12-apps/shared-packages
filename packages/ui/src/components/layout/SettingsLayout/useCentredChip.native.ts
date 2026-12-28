import * as React from 'react';
import {
  AccessibilityInfo,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollView,
} from 'react-native';

import type { StripSpacing } from './SettingsLayout.look.native';
import { SCROLL_QUIET_MS } from './SettingsLayout.metrics';
import { centredOffset, StripCourse } from './SettingsSectionChips.course';

/** How often a scroll is reported, in ms: about once a frame. */
const REPORT_EVERY_MS = 16;

/** Whether to jump instead of gliding, read when a scroll starts. True until the system has answered. */
function useReducedMotionRef(): React.RefObject<boolean> {
  const reduced = React.useRef(true);
  React.useEffect(() => {
    const read = (value: boolean): void => {
      reduced.current = value;
    };
    AccessibilityInfo.isReduceMotionEnabled().then(read, () => undefined);
    // react-native-web returns nothing where the browser has no `matchMedia`, against React Native's own type.
    const listener: { remove: () => void } | undefined = AccessibilityInfo.addEventListener('reduceMotionChanged', read);
    return () => listener?.remove();
  }, []);
  return reduced;
}

/**
 * Calls back once {@link SCROLL_QUIET_MS} have passed since the last `watch`.
 * It waits for a frame too: after a busy spell the timer can fire before the
 * scroll events that were held up, and those come before the frame does.
 */
function quietWatch(onQuiet: () => void): { watch: () => void; cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;
  const cancel = (): void => {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
  };
  const watch = (): void => {
    cancel();
    timer = setTimeout(() => {
      frame = requestAnimationFrame(onQuiet);
    }, SCROLL_QUIET_MS);
  };
  return { watch, cancel };
}

interface CentredChipOptions {
  /** The chips' ids in order, joined by `chipIdsKey`. */
  idsKey: string;
  activeItemId: string | undefined;
  spacing: StripSpacing;
}

/**
 * Keeps the open section's chip in view: when the open section or the sections
 * change, and when a chip or the strip changes width, unless the visitor has
 * scrolled the strip since ({@link StripCourse}). It jumps under reduced motion.
 */
export function useCentredChip({ idsKey, activeItemId, spacing }: CentredChipOptions) {
  const ref = React.useRef<ScrollView>(null);
  const widths = React.useRef(new Map<string, number>());
  const strip = React.useRef(0);
  const content = React.useRef<number>(undefined);
  const [course] = React.useState(() => new StripCourse());
  const reduced = useReducedMotionRef();
  const { gap, start, end } = spacing;

  const latest = React.useRef<() => void>(() => undefined);
  const [quiet] = React.useState(() =>
    quietWatch(() => {
      if (course.settle()) latest.current();
    }),
  );
  React.useEffect(() => quiet.cancel, [quiet]);

  const centre = React.useCallback(() => {
    if (activeItemId === undefined || !course.free) return;
    const ids = idsKey.split('\u0000');
    const target = centredOffset({
      widths: ids.map((id) => widths.current.get(id)),
      index: ids.indexOf(activeItemId),
      strip: strip.current,
      content: content.current,
      gap,
      start,
      end,
    });
    if (target === undefined || !course.headFor(target)) return;
    // The quiet of the scroll before this one is no verdict on this one.
    quiet.cancel();
    ref.current?.scrollTo({ x: target, animated: !reduced.current });
  }, [activeItemId, course, end, gap, idsKey, quiet, reduced, start]);

  React.useLayoutEffect(() => {
    latest.current = centre;
  });
  // Run by what makes the strip its own again, not by `centre`: a new theme spacing is no new section.
  React.useEffect(() => {
    course.release();
    latest.current();
  }, [activeItemId, course, idsKey]);

  const onScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>): void => {
    const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
    course.report({ offset: contentOffset.x, furthest: contentSize.width - layoutMeasurement.width });
    quiet.watch();
  };
  // It may have stopped the last report there was, and still needs its verdict.
  const onGesture = (): void => {
    course.touch();
    quiet.watch();
  };
  const stripProps = {
    ref,
    scrollEventThrottle: REPORT_EVERY_MS,
    onLayout: (event: LayoutChangeEvent) => {
      strip.current = event.nativeEvent.layout.width;
      centre();
    },
    onContentSizeChange: (width: number) => {
      content.current = width;
      centre();
    },
    onScroll,
    // A device's last word on where a scroll ended. Not itself the verdict: it can be of the scroll just replaced.
    onMomentumScrollEnd: onScroll,
    onScrollBeginDrag: () => course.drag(),
    // react-native-web reports no drag: a browser's gestures come through these. A device sends no wheel, and no key.
    onTouchMove: onGesture,
    ...({ onWheel: onGesture, onKeyDown: onGesture } as object),
  };
  const onChipLayout = (id: string, event: LayoutChangeEvent): void => {
    widths.current.set(id, event.nativeEvent.layout.width);
    centre();
  };
  return { stripProps, onChipLayout };
}
