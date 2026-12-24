/** The widths a scroller measures for the paddings its arithmetic cannot count. */
import * as React from 'react';
import type { LayoutChangeEvent } from 'react-native';

/**
 * Taken as reported, and none kept once that View is gone. The arranging View's is
 * the one a grid lays its cells out in. A `container` queries the probe's, which
 * no scroll bar changes: a `below` can make a narrower box shorter, so a query
 * that took the bar off would bring the bar and drop it for ever.
 */
export function useViewWidth(mounted: boolean) {
  const [width, setWidth] = React.useState<number | null>(null);
  if (!mounted && width !== null) setWidth(null);
  const onLayout = React.useCallback((event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width), []);
  return { width, onLayout: mounted ? onLayout : undefined };
}

/**
 * The scroller's frame width, which its scroll bar does not narrow. The handler
 * is there from the mount, as react-native-web never starts observing a View
 * later; nothing is redrawn for a width until it is `needed`.
 */
export function useFrameWidth(scroll: boolean, needed: boolean) {
  const latest = React.useRef<number | null>(null);
  const [width, setWidth] = React.useState<number | null>(null);
  const onLayout = React.useCallback(
    (event: LayoutChangeEvent) => {
      latest.current = event.nativeEvent.layout.width;
      if (needed) setWidth(latest.current);
    },
    [needed],
  );
  React.useLayoutEffect(() => {
    if (!scroll) latest.current = null;
    if (needed) setWidth(latest.current);
  }, [scroll, needed]);
  return { width: needed ? width : null, onLayout };
}

/** Both handlers: the caller's own `onLayout`, and the measure a grid or a container needs. */
export function bothLayouts(own: ((event: LayoutChangeEvent) => void) | undefined, measure: (event: LayoutChangeEvent) => void) {
  return (event: LayoutChangeEvent) => {
    own?.(event);
    measure(event);
  };
}
