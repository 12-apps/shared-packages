import * as React from 'react';
import type { LayoutChangeEvent, ScrollView } from 'react-native';

import { nextFrame } from '../../../platform/focused-field.native';

/**
 * What `scroll="end"` adds to the `ScrollView`: the end kept in view on every
 * layout and content-size change, and taps that reach a control while the
 * keyboard is open. A plain `scroll` box leaves those taps to React Native.
 * The scroll waits for `nextFrame`, by when the layout the event tells of is
 * mounted; a box gone by then has no scroller left to move.
 */
export function useKeptEnd(keep: boolean, frameLayout: (event: LayoutChangeEvent) => void) {
  const scroller = React.useRef<ScrollView>(null);
  if (!keep) return { onLayout: frameLayout, keyboardShouldPersistTaps: undefined };
  const toEnd = () => {
    void nextFrame().then(() => scroller.current?.scrollToEnd({ animated: false }));
  };
  const onLayout = (event: LayoutChangeEvent) => {
    toEnd();
    frameLayout(event);
  };
  return { ref: scroller, onLayout, onContentSizeChange: toEnd, keyboardShouldPersistTaps: 'handled' } as const;
}
