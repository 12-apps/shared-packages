import * as React from 'react';
import { ScrollView, type LayoutChangeEvent } from 'react-native';

import { useFieldScroller, useLessRoom, type ScrollViewProps } from '../../../platform/field-scroller.native';
import { revealFocusedField, type FieldScroller } from '../../../platform/focused-field.native';
import { ScrollScope } from '../../../platform/scroll-scope.native';

/** The scrollers the last focus event went through, from the innermost out. */
interface FocusPath {
  event: object | null;
  scrollers: FieldScroller[];
}

/** Shared by a scroller and those inside it: any of them can be the one that lost the room. */
const FocusPathContext = React.createContext<React.RefObject<FocusPath> | null>(null);

/**
 * What a dialog's body scrolls in: a `ScrollView` that brings the focused field
 * back into view when the keyboard takes part of its room. What the host asks
 * for through `onFocus`, `onLayout` and `ref` it still gets.
 */
export function DialogScroller({ ref, onFocus, onLayout, children, ...others }: ScrollViewProps): React.JSX.Element {
  const { at, props } = useFieldScroller();
  const outer = React.useContext(FocusPathContext);
  const own = React.useRef<FocusPath>({ event: null, scrollers: [] });
  const path = outer ?? own;
  const onRoom = useLessRoom(() => void revealFocusedField(path.current.scrollers));
  React.useImperativeHandle(ref, () => at.current.node as unknown as ScrollView, [at]);

  return (
    <ScrollView
      // The first tap on a button inside does its work; it does not only close the keyboard.
      keyboardShouldPersistTaps="handled"
      {...others}
      ref={props.ref}
      onFocus={(event) => {
        props.onFocus(event);
        if (path.current.event !== event.nativeEvent) {
          path.current = { event: event.nativeEvent, scrollers: [] };
        }
        path.current.scrollers.push(at.current);
        onFocus?.(event);
      }}
      onLayout={(event: LayoutChangeEvent) => {
        onRoom(event);
        onLayout?.(event);
      }}
    >
      <FocusPathContext.Provider value={path}>
        <ScrollScope at={at}>{children}</ScrollScope>
      </FocusPathContext.Provider>
    </ScrollView>
  );
}
