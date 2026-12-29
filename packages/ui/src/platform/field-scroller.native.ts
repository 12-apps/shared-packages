import * as React from 'react';
import type { LayoutChangeEvent, ScrollView } from 'react-native';

import { noteField, type FieldScroller, type ScrollerNode } from './focused-field.native';
import { hearsTaps, noteDrag } from './scroll-since-tap.native';

export type ScrollViewProps = React.ComponentProps<typeof ScrollView> & { ref?: React.Ref<ScrollView> };

/** What `revealFocusedField` needs of a `ScrollView`, and the props that keep it. */
export function useFieldScroller(): {
  at: React.RefObject<FieldScroller>;
  props: { ref: (node: ScrollView | null) => void; onFocus: NonNullable<ScrollViewProps['onFocus']> } & typeof hearsTaps & { onScrollBeginDrag: () => void };
} {
  const at = React.useRef<FieldScroller>({ node: null, field: null });
  const [props] = React.useState(() => ({
    ...hearsTaps,
    onScrollBeginDrag: noteDrag,
    ref: (node: ScrollView | null): void => {
      at.current.node = node as unknown as ScrollerNode | null;
    },
    onFocus: (event: { nativeEvent: object; target?: unknown }): void => noteField(at.current, event),
  }));
  return { at, props };
}

/** An `onLayout` that answers less room: the keyboard opened, or grew. More room hides nothing. */
export function useLessRoom(onLess: () => void): (event: LayoutChangeEvent) => void {
  const room = React.useRef(0);
  return ({ nativeEvent }) => {
    const next = nativeEvent.layout.height;
    const shrank = next < room.current;
    room.current = next;
    if (shrank) onLess();
  };
}
