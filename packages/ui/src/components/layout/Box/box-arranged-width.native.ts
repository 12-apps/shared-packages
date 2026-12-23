/** The width of one mounted View, for the paddings a scroller's arithmetic cannot count. */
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
