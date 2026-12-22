import * as React from 'react';
import {
  AccessibilityInfo,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollView,
} from 'react-native';

import type { StripSpacing } from './SettingsLayout.look.native';
import { centredOffset, StripCourse } from './SettingsSectionChips.course';

/** How often a scroll is reported, in ms: about once a frame. */
const REPORT_EVERY_MS = 16;

/** Whether to jump instead of gliding, read when a scroll starts. True until the system has answered. */
function useReducedMotionRef(): React.RefObject<boolean> {
  const reduced = React.useRef(true);
  React.useEffect(() => {
    let live = true;
    const read = (value: boolean): void => {
      if (live) reduced.current = value;
    };
    AccessibilityInfo.isReduceMotionEnabled().then(read, () => undefined);
    // react-native-web returns nothing where the browser has no `matchMedia`, against React Native's own type.
    const listener: { remove: () => void } | undefined = AccessibilityInfo.addEventListener('reduceMotionChanged', read);
    return () => {
      live = false;
      listener?.remove();
    };
  }, []);
  return reduced;
}

/** A wheel that moves a row: a sideways one, or one turned sideways with shift. */
function isSidewaysWheel(event: { deltaX?: number; deltaY?: number; shiftKey?: boolean }): boolean {
  return event.shiftKey === true || Math.abs(event.deltaX ?? 0) > Math.abs(event.deltaY ?? 0);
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
 * scrolled the strip since. Its own scroll never counts as the visitor's
 * ({@link StripCourse}), and it jumps under reduced motion.
 */
export function useCentredChip({ idsKey, activeItemId, spacing }: CentredChipOptions) {
  const ref = React.useRef<ScrollView>(null);
  const widths = React.useRef(new Map<string, number>());
  const strip = React.useRef(0);
  const [course] = React.useState(() => new StripCourse());
  const reduced = useReducedMotionRef();
  const { gap, start, end } = spacing;

  const centre = React.useCallback(() => {
    if (activeItemId === undefined || course.visitorScrolled) return;
    const ids = idsKey.split('\u0000');
    const target = centredOffset({
      widths: ids.map((id) => widths.current.get(id)),
      index: ids.indexOf(activeItemId),
      strip: strip.current,
      gap,
      start,
      end,
    });
    if (target === undefined || !course.headFor(target)) return;
    ref.current?.scrollTo({ x: target, animated: !reduced.current });
  }, [activeItemId, course, end, gap, idsKey, reduced, start]);

  // Declared by what makes the strip its own again, not by `centre`: a new theme spacing is no new section.
  const latest = React.useRef(centre);
  React.useLayoutEffect(() => {
    latest.current = centre;
  });
  React.useEffect(() => {
    course.release();
    latest.current();
  }, [activeItemId, course, idsKey]);

  const stripProps = {
    ref,
    scrollEventThrottle: REPORT_EVERY_MS,
    onLayout: (event: LayoutChangeEvent) => {
      strip.current = event.nativeEvent.layout.width;
      centre();
    },
    onScroll: ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
      course.report({ offset: contentOffset.x, furthest: contentSize.width - layoutMeasurement.width });
    },
    onScrollBeginDrag: () => course.drag(),
    // react-native-web reports no drag: a browser's touch and wheel come through these, and a device sends no wheel.
    onTouchMove: () => course.interrupt(),
    ...({ onWheel: (event: object) => isSidewaysWheel(event) && course.interrupt() } as object),
  };
  const onChipLayout = (id: string, event: LayoutChangeEvent): void => {
    widths.current.set(id, event.nativeEvent.layout.width);
    centre();
  };
  return { stripProps, onChipLayout };
}
