import * as React from 'react';
import { ScrollView, StyleSheet, View, type LayoutChangeEvent, type ViewStyle } from 'react-native';

import { ALERT_DIALOG_NATIVE } from './AlertDialog.metrics';
import { useFieldScroller } from '../../../platform/field-scroller.native';
import { revealFocusedField, revealView } from '../../../platform/focused-field.native';
import { ScrollScope, useKeepFieldInView } from '../../../platform/scroll-scope.native';

interface Heights {
  header: number;
  footer: number;
  words: number;
  /** What the window leaves the column. */
  room: number;
}

/**
 * The column's least height. The words give way down to one line before a
 * button is cut. Where even that is too much the column has to scroll, and then
 * the words keep a height a finger can scroll and a field can be read in.
 */
function columnMinHeight({ header, footer, words, room }: Heights): number {
  const fixed = header + footer;
  const tightest = fixed + Math.min(words, ALERT_DIALOG_NATIVE.bodyLineHeight);
  return tightest <= room ? tightest : fixed + Math.min(words, ALERT_DIALOG_NATIVE.bodyMinHeight);
}

interface AlertDialogBodyProps {
  /** The X, over the column's corner. */
  close: React.ReactNode;
  header: React.ReactNode;
  footer: React.ReactNode;
  contentTestID: string;
  /** Room beside the title, the words and the buttons, `null` for none; the X ignores it. */
  sides: ViewStyle | null;
  contentPadding: { paddingTop: number; paddingBottom: number; paddingLeft: number; paddingRight: number };
  /** The dialog's own scroller: it knows which field was last focused. */
  outer: ReturnType<typeof useFieldScroller>;
  /** The window is up. */
  shown: boolean;
  /** The button the dialog opened on, `null` when none could hold the focus. */
  opening: React.RefObject<View | null>;
  children: React.ReactNode;
}

/**
 * The paper's column. The words scroll between the title and the buttons, which
 * stay in view. A window too short for the title, the buttons and a line of
 * the words (a phone on its side, the keyboard up, a large system font) scrolls
 * the column as well, by what is missing: nothing is ever out of reach.
 */
export function AlertDialogBody({
  close,
  header,
  footer,
  contentTestID,
  sides,
  contentPadding,
  outer,
  shown,
  opening,
  children,
}: AlertDialogBodyProps): React.JSX.Element {
  const inner = useFieldScroller();
  const [heights, setHeights] = React.useState<Heights>({ header: 0, footer: 0, words: 0, room: 0 });
  const measured = (part: keyof Heights, height: number): void =>
    setHeights((was) => (Math.abs(was[part] - height) < 1 ? was : { ...was, [part]: height }));
  const onHeight =
    (part: keyof Heights) =>
    ({ nativeEvent }: LayoutChangeEvent): void =>
      measured(part, nativeEvent.layout.height);

  // The button takes the focus before anything is measured. The heights then give
  // the words their room, and in a short window that pushes the button out. Once
  // an opening, whatever is measured anew after it, such as a title that comes
  // late: a place scrolled to is kept. A text field inside that took the focus by
  // itself is what comes into view instead, out of the words and then the paper.
  const measuredAll = [header ? heights.header : 1, heights.footer, heights.words, heights.room].every((height) => height > 0);
  const revealed = React.useRef(false);
  React.useEffect(() => {
    if (!shown) revealed.current = false;
    if (!shown || !measuredAll || revealed.current) return;
    revealed.current = true;
    if (opening.current) void revealView(opening.current, outer.at.current);
    void revealFocusedField([...(outer.at.current.inside ?? []), outer.at.current]);
  }, [shown, measuredAll, opening, outer.at]);

  const onLessRoom = useKeepFieldInView(outer.at);
  const onRoom = (event: LayoutChangeEvent): void => {
    onHeight('room')(event);
    onLessRoom(event);
  };

  return (
    <ScrollScope at={outer.at}>
      <ScrollView
        {...outer.props}
        style={styles.column}
        contentContainerStyle={[styles.columnContent, { minHeight: columnMinHeight(heights) }, sides]}
        alwaysBounceVertical={false}
        keyboardShouldPersistTaps="handled"
        onLayout={onRoom}
      >
        {close}
        <View onLayout={onHeight('header')}>{header}</View>
        <ScrollScope at={inner.at}>
          <ScrollView
            {...inner.props}
            testID={contentTestID}
            style={styles.words}
            contentContainerStyle={contentPadding}
            // With nothing left of its own to scroll, a drag here belongs to the column.
            alwaysBounceVertical={false}
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={(_width, height) => measured('words', height)}
          >
            {children}
          </ScrollView>
        </ScrollScope>
        <View onLayout={onHeight('footer')}>{footer}</View>
      </ScrollView>
    </ScrollScope>
  );
}

const styles = StyleSheet.create({
  /**
   * Never past its content: a `ScrollView` grows unless it is told not to, and a
   * paper whose child grows is as high as the window on a device, whatever it says.
   */
  column: { flexGrow: 0, flexShrink: 1 },
  columnContent: { flexShrink: 1 },
  /** Takes what the title and the buttons leave. */
  words: { flexGrow: 1, flexShrink: 1 },
});
