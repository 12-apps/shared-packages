import * as React from 'react';
import { AccessibilityInfo, Platform, type GestureResponderEvent, type NativeTouchEvent, type ViewProps } from 'react-native';

import type { PlanePoint } from './RegionMap.helpers';
import type { BoxSize } from './RegionMap.size.native';

/** How far, in dp, a finger may slip and still be tapping. */
const TAP_SLIP = 10;

type Landing = Pick<NativeTouchEvent, 'pageX' | 'pageY'>;

const slipped = (from: Landing, { pageX, pageY }: Landing): boolean =>
  Math.max(Math.abs(pageX - from.pageX), Math.abs(pageY - from.pageY)) > TAP_SLIP;

/**
 * Whether Android's screen reader is on. Android alone needs it: iOS hears
 * `onAccessibilityTap`, and react-native-web says yes in every browser. Until
 * the device answers, and where it does not, a touch is a finger's.
 */
function useAndroidReader(): React.RefObject<boolean> {
  const on = React.useRef(false);
  React.useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    // A change is newer than a first answer still on its way.
    let awaited = true;
    void AccessibilityInfo.isScreenReaderEnabled().then(
      (first) => {
        if (awaited) on.current = first;
      },
      () => undefined,
    );
    const subscription = AccessibilityInfo.addEventListener('screenReaderChanged', (next) => {
      awaited = false;
      on.current = next;
    });
    return () => subscription.remove();
  }, []);
  return on;
}

/**
 * A tap on the drawing, heard as fractions of it. The touch is never held: a
 * scroll view may take it at any time, and a swipe or a second finger is not a
 * tap. Without `onTap` nothing is claimed.
 */
export function useMapTap(onTap: ((at: PlanePoint) => void) | undefined, stage: BoxSize | null): ViewProps {
  const landing = React.useRef<Landing | null>(null);
  const reader = useAndroidReader();
  if (!onTap) return {};
  const watch = ({ nativeEvent }: GestureResponderEvent): void => {
    if (!landing.current) return;
    if (nativeEvent.touches.length > 1 || slipped(landing.current, nativeEvent)) landing.current = null;
  };
  return {
    onStartShouldSetResponder: () => true,
    onResponderGrant: ({ nativeEvent: { pageX, pageY } }) => {
      landing.current = { pageX, pageY };
    },
    onResponderStart: watch,
    onResponderMove: watch,
    onResponderRelease: (event) => {
      watch(event);
      const { locationX, locationY } = event.nativeEvent;
      if (landing.current && stage && !reader.current) onTap({ x: locationX / stage.width, y: locationY / stage.height });
      landing.current = null;
    },
    // A screen reader's double tap names no area, so it does nothing: its way in
    // is the list. iOS asks here before it touches; on Android `reader` drops the touch.
    onAccessibilityTap: () => undefined,
  };
}
