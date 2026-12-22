import * as React from 'react';
import { ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { ALERT_DIALOG_NATIVE } from './AlertDialog.metrics';
import { fieldOf, revealFocusedField, type FieldScroller, type ScrollerNode } from '../../../platform/focused-field.native';

type ScrollerProps = Pick<React.ComponentProps<typeof ScrollView>, 'onFocus'> & { ref: React.Ref<ScrollView> };

/** What `revealFocusedField` needs of a scroller, and the props that keep it. */
export function useScroller(): { at: React.RefObject<FieldScroller>; props: ScrollerProps } {
  const at = React.useRef<FieldScroller>({ node: null, field: null });
  const props = React.useMemo<ScrollerProps>(
    () => ({
      ref: (node) => {
        at.current.node = node as unknown as ScrollerNode | null;
      },
      onFocus: (event) => {
        at.current.field = fieldOf(event);
      },
    }),
    [],
  );
  return { at, props };
}

interface AlertDialogBodyProps {
  /** The X, over the column's corner. */
  close: React.ReactNode;
  header: React.ReactNode;
  footer: React.ReactNode;
  contentTestID: string;
  contentPadding: { paddingTop: number; paddingBottom: number; paddingLeft: number; paddingRight: number };
  /** The dialog's own scroller: it knows which field was last focused. */
  outer: ReturnType<typeof useScroller>;
  children: React.ReactNode;
}

/**
 * The paper's column. The words scroll between the title and the buttons, which
 * stay in view. A window too short for the title, the buttons and a little of
 * the words (a phone on its side, the keyboard up, a large system font) scrolls
 * the column as well, by what is missing: nothing is ever out of reach.
 */
export function AlertDialogBody({
  close,
  header,
  footer,
  contentTestID,
  contentPadding,
  outer,
  children,
}: AlertDialogBodyProps): React.JSX.Element {
  const inner = useScroller();
  const [heights, setHeights] = React.useState({ header: 0, footer: 0, words: 0 });
  const measured = (part: keyof typeof heights, height: number): void =>
    setHeights((was) => (Math.abs(was[part] - height) < 1 ? was : { ...was, [part]: height }));
  const onHeight =
    (part: keyof typeof heights) =>
    ({ nativeEvent }: LayoutChangeEvent): void =>
      measured(part, nativeEvent.layout.height);
  const minHeight = heights.header + Math.min(heights.words, ALERT_DIALOG_NATIVE.bodyMinHeight) + heights.footer;

  // Less room means the keyboard opened, or grew. More room hides nothing.
  const room = React.useRef(0);
  const onRoom = ({ nativeEvent }: LayoutChangeEvent): void => {
    const next = nativeEvent.layout.height;
    const shrank = next < room.current;
    room.current = next;
    if (shrank) void revealFocusedField([inner.at.current, outer.at.current]);
  };

  return (
    <ScrollView
      {...outer.props}
      style={styles.scroller}
      contentContainerStyle={[styles.scroller, { minHeight }]}
      alwaysBounceVertical={false}
      keyboardShouldPersistTaps="handled"
      onLayout={onRoom}
    >
      {close}
      <View style={styles.fixed} onLayout={onHeight('header')}>
        {header}
      </View>
      <ScrollView
        {...inner.props}
        testID={contentTestID}
        style={styles.scroller}
        contentContainerStyle={contentPadding}
        // With nothing left of its own to scroll, a drag here belongs to the column.
        alwaysBounceVertical={false}
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={(_width, height) => measured('words', height)}
      >
        {children}
      </ScrollView>
      <View style={styles.fixed} onLayout={onHeight('footer')}>
        {footer}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroller: { flexGrow: 1, flexShrink: 1 },
  fixed: { flexShrink: 0 },
});
