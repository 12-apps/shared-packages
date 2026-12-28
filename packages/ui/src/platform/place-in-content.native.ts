import type { ScrollView, View } from 'react-native';

import type { ScrollerNode } from './focused-field.native';

/** A view's place inside the content of a `ScrollView`, as `onLayout` says it: scrolling left out. */
export type PlaceInContent = { x: number; y: number; width: number; height: number };

/**
 * ASKS `view` WHERE IT IS inside the content of `scroller`, its ancestor.
 *
 * `measureLayout` and not `measure`: on Android's old architecture `measure`
 * gives 0, 0 for every view. Against the content and not the scroller, so what
 * is scrolled does not count: read in React Native 0.83.1 for both architectures
 * and in react-native-web 0.20.
 *
 * `onUnknown` is for a view that cannot be measured: what is known of it from
 * its layouts is still the best there is. The answer comes at once or later;
 * the function returned drops one that has not come.
 */
export function askPlace(view: View, scroller: ScrollView | null, onPlace: (place: PlaceInContent) => void, onUnknown: () => void): () => void {
  let asked = true;
  const unknown = (): void => {
    if (asked) onUnknown();
  };
  const content = (scroller as unknown as ScrollerNode | null)?.getInnerViewRef();
  if (content) {
    view.measureLayout(
      content as unknown as Parameters<View['measureLayout']>[0],
      (x, y, width, height) => {
        if (asked) onPlace({ x, y, width, height });
      },
      unknown,
    );
  } else {
    unknown();
  }
  return () => {
    asked = false;
  };
}
