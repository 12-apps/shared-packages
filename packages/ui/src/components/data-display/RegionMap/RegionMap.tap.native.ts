import * as React from 'react';
import type { GestureResponderEvent, NativeTouchEvent, ViewProps } from 'react-native';

import type { PlanePoint } from './RegionMap.helpers';
import type { BoxSize } from './RegionMap.size.native';

/** How far, in dp, a finger may slip and still be tapping. */
const TAP_SLIP = 10;

type Landing = Pick<NativeTouchEvent, 'pageX' | 'pageY'>;

const slipped = (from: Landing, { pageX, pageY }: Landing): boolean =>
  Math.max(Math.abs(pageX - from.pageX), Math.abs(pageY - from.pageY)) > TAP_SLIP;

/**
 * A tap on the drawing, heard as fractions of it. The touch is never held: a
 * scroll view may take it at any time, and a swipe or a second finger is not a
 * tap. Without `onTap` nothing is claimed.
 */
export function useMapTap(onTap: ((at: PlanePoint) => void) | undefined, stage: BoxSize | null): ViewProps {
  const landing = React.useRef<Landing | null>(null);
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
      if (landing.current && stage) onTap({ x: locationX / stage.width, y: locationY / stage.height });
      landing.current = null;
    },
    // A screen reader's double tap would press the middle of the drawing:
    // answered here, it does nothing. Its way in is the list.
    onAccessibilityTap: () => undefined,
  };
}
