/** The width of the View that arranges a scroller's children, for the paddings the arithmetic cannot count. */
import * as React from 'react';
import { StyleSheet, type LayoutChangeEvent } from 'react-native';

import type { NativeBoxLayout } from './box-layout';
import type { BoxProps } from './Box.types.native';

type Seen = { cause: string; latest: number | null; kept: number | null; narrow: number | null };

const NOTHING: Seen = { cause: '', latest: null, kept: null, narrow: null };

/** The latest report is kept, but for the one that would narrow the View back to what it just widened from. */
function taken(seen: Seen, width: number): Seen {
  if (width === seen.narrow) return { ...seen, latest: width };
  const narrow = seen.kept !== null && width > seen.kept ? seen.kept : seen.narrow;
  return { ...seen, latest: width, kept: width, narrow };
}

/**
 * A scroll bar that takes width narrows that View, a narrower View can arrange
 * the children shorter, and the bar goes again: taken as reported, the two
 * widths alternate for ever. So once it widened, the width it widened from is
 * ignored, until the scroller's own width or a padding changes, neither of which
 * a bar moves. What was reported last is taken then. None is kept once that
 * View is gone.
 */
export function useArrangedWidth(mounted: boolean, base: NativeBoxLayout, style: BoxProps['style']) {
  const [scroller, setScroller] = React.useState<number | null>(null);
  const [seen, setSeen] = React.useState(NOTHING);
  const paddings = Object.entries({ ...StyleSheet.flatten([base, style]) }).filter(([key]) => key.startsWith('padding'));
  const cause = JSON.stringify([scroller, paddings]);
  if (mounted && seen.cause !== cause) setSeen({ cause, latest: seen.latest, kept: seen.latest, narrow: null });
  if (!mounted && seen !== NOTHING) setSeen(NOTHING);
  const onLayout = React.useCallback((event: LayoutChangeEvent) => {
    const { width } = event.nativeEvent.layout;
    setSeen((last) => taken(last, width));
  }, []);
  const onScrollerLayout = React.useCallback((event: LayoutChangeEvent) => setScroller(event.nativeEvent.layout.width), []);
  return { width: seen.kept, onLayout, onScrollerLayout };
}
