/** The width of the View that arranges a scroller's children, for the paddings the arithmetic cannot count. */
import * as React from 'react';
import { StyleSheet, type LayoutChangeEvent } from 'react-native';

import type { NativeBoxLayout } from './box-layout';
import type { BoxProps } from './Box.types.native';

const NOTHING = { cause: '', latest: null as number | null, kept: null as number | null, fresh: true };

/**
 * A scroll bar that takes width narrows that View, a narrower View can arrange
 * the children shorter, and the bar goes again: taken as reported, the two
 * widths alternate for ever. So the widest report is kept, until the scroller's
 * own width or a padding changes, neither of which a bar moves. The first report
 * after such a change is taken whatever it is, and so is one that came just
 * before it. None is kept once that View is gone.
 */
export function useArrangedWidth(mounted: boolean, base: NativeBoxLayout, style: BoxProps['style']) {
  const [scroller, setScroller] = React.useState<number | null>(null);
  const [seen, setSeen] = React.useState(NOTHING);
  const paddings = Object.entries({ ...StyleSheet.flatten([base, style]) }).filter(([key]) => key.startsWith('padding'));
  const cause = JSON.stringify([scroller, paddings]);
  if (mounted && seen.cause !== cause) setSeen({ cause, latest: seen.latest, kept: seen.latest, fresh: true });
  if (!mounted && seen !== NOTHING) setSeen(NOTHING);
  const onLayout = React.useCallback((event: LayoutChangeEvent) => {
    const { width } = event.nativeEvent.layout;
    setSeen((last) => ({ ...last, latest: width, fresh: false, kept: last.fresh || last.kept === null ? width : Math.max(last.kept, width) }));
  }, []);
  const onScrollerLayout = React.useCallback((event: LayoutChangeEvent) => setScroller(event.nativeEvent.layout.width), []);
  return { width: seen.kept, onLayout, onScrollerLayout };
}
