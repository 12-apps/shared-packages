import * as React from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ViewStyle } from 'react-native';

import { listContentStyle, messageTextStyle, optionStyle, paperStyle, rowStyle } from './field-list.look.native';
import { FIELD_LIST } from './field-list.metrics';
import { placeFieldList, type FieldListPlace } from './field-list.place.native';
import type { FieldListMessage, FieldListRow, FieldWithListProps } from './FieldWithList.types.native';
import { webKeepsFocus, webRole } from '../../../platform/aria';
import { useKeyboardTop } from '../../../platform/keyboard-overlap.native';
import { useFollowedBoxes } from '../../../platform/use-followed-boxes.native';
import { OnPageTheme, usePageTheme } from '../../../provider/PageTheme.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { useCursorScroll, type CursorScroll } from '../PickerSheet/PickerSheet.cursor.native';

type ListProps = Pick<
  FieldWithListProps,
  'listId' | 'label' | 'rows' | 'activeIndex' | 'query' | 'onHover' | 'message' | 'paperTestID' | 'listTestID'
> & { onTouchStart: () => void; onAccessibilityEscape: (() => void) | undefined };

/**
 * In a browser the arrows walk the rows from the field, so Tab leaves the field for the next one. The list
 * itself too: a browser makes a scroller with nothing to focus in it a tab stop. A device keeps the rows in
 * reach of a keyboard attached to it.
 */
const outOfTabOrder = (): { tabIndex: -1 | undefined } => ({ tabIndex: Platform.OS === 'web' ? -1 : undefined });

interface RowProps {
  row: FieldListRow;
  active: boolean;
  onHover: () => void;
  /** Set on the row to keep in view alone. */
  pressRef: React.Ref<View> | undefined;
}

function Row({ row, active, onHover, pressRef }: RowProps): React.JSX.Element {
  const theme = useUiTheme();
  const disabled = row.disabled === true;
  return (
    <Pressable
      ref={pressRef}
      id={row.id}
      role="option"
      {...outOfTabOrder()}
      aria-selected={row.selected}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={row.onPick}
      onHoverIn={onHover}
      testID={row.testID}
      style={({ pressed }) => optionStyle(theme, { washed: active || pressed, chosen: row.chosen === true, disabled })}
    >
      {row.content}
    </Pressable>
  );
}

function Message({ text, busy, testID }: FieldListMessage): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View testID={testID} style={rowStyle(theme, { washed: false, disabled: false })}>
      {busy === true ? (
        <ActivityIndicator
          // iOS has two sizes and no number between them.
          size={Platform.OS === 'ios' ? 'small' : FIELD_LIST.spinner}
          color={theme.palette.primary.main}
        />
      ) : null}
      <Text style={messageTextStyle(theme)}>{text}</Text>
    </View>
  );
}

/** The paper and what scrolls in it. It never takes the focus from the field. */
function Paper(props: ListProps & { scroll: CursorScroll; style: ViewStyle }): React.JSX.Element {
  const { listId, label, rows, activeIndex, onHover, message, scroll, style } = props;
  const theme = usePageTheme();
  return (
    <OnPageTheme>
      <View
        testID={props.paperTestID}
        onTouchStart={props.onTouchStart}
        onAccessibilityEscape={props.onAccessibilityEscape}
        {...webKeepsFocus()}
        style={[paperStyle(theme), styles.paper, style]}
      >
        <ScrollView
          ref={scroll.listRef}
          id={listId}
          {...webRole('listbox')}
          {...outOfTabOrder()}
          aria-label={label}
          testID={props.listTestID}
          // The first tap picks: without this it only puts the keyboard away.
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled
        >
          <View ref={scroll.contentRef} style={listContentStyle}>
            {rows.map((row, index) => (
              <Row
                key={row.key}
                row={row}
                active={index === activeIndex}
                onHover={() => onHover?.(index)}
                pressRef={index === Math.max(activeIndex, 0) ? scroll.activeRowRef : undefined}
              />
            ))}
            {message === undefined ? null : <Message {...message} />}
          </View>
        </ScrollView>
      </View>
    </OnPageTheme>
  );
}

/**
 * Before it has a place it is laid out and not seen, so the ids the field names are there at once.
 * It takes no pointer: a mouse resting on the field may be over one of its rows.
 */
const UNPLACED: ViewStyle = { opacity: 0, left: 0, top: 0, pointerEvents: 'none' };

/** Where the window stops showing the page: at the keyboard, or at its own end in a browser, whose document may be longer. */
function useVisibleEnd(): number | null {
  const keyboardTop = useKeyboardTop();
  const { height } = useWindowDimensions();
  // No height is a window not measured yet.
  return Platform.OS === 'web' && height > 0 ? height : keyboardTop;
}

/** The list over the whole page, on its field's edge wherever the field goes. */
export function FloatingList({ field, ...list }: ListProps & { field: React.RefObject<View | null> }): React.JSX.Element {
  const layer = React.useRef<View>(null);
  const [layoutWidth, setLayoutWidth] = React.useState<number | null>(null);
  const scroll = useCursorScroll(list.activeIndex, list.query);
  const visibleEnd = useVisibleEnd();
  const boxes = useFollowedBoxes({ field, layer, content: scroll.contentRef });
  const place: FieldListPlace | null =
    boxes && placeFieldList(boxes, { maxHeight: FIELD_LIST.maxHeight, visibleEnd, layoutWidth });
  return (
    <View
      ref={layer}
      onLayout={(event) => setLayoutWidth(event.nativeEvent.layout.width)}
      style={[StyleSheet.absoluteFill, styles.layer]}
    >
      <Paper {...list} scroll={scroll} style={{ position: 'absolute', ...(place ?? UNPLACED) }} />
    </View>
  );
}

/** With no host there is no "over the page": the list takes its own room under the field. */
export function InlineList(list: ListProps): React.JSX.Element {
  const scroll = useCursorScroll(list.activeIndex, list.query);
  return <Paper {...list} scroll={scroll} style={{ maxHeight: FIELD_LIST.maxHeight }} />;
}

const styles = StyleSheet.create({
  layer: { pointerEvents: 'box-none' },
  paper: { overflow: 'hidden' },
});
