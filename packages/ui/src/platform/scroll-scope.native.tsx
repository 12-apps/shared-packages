import * as React from 'react';
import { ScrollView, type LayoutChangeEvent } from 'react-native';

import { useFieldScroller, useLessRoom, type ScrollViewProps } from './field-scroller.native';
import { revealField, revealFocusedField, type Field, type FieldScroller } from './focused-field.native';
import { hearsTaps, noteDrag, noteTap } from './scroll-since-tap.native';

type Around = readonly React.RefObject<FieldScroller>[];

const NONE: Around = [];

const ScrollScopeContext = React.createContext<Around>(NONE);

/** The scrollers around the caller, from the innermost out. */
export const useScrollersAround = (): Around => React.useContext(ScrollScopeContext);

/** Tells what a scroller holds which scroller it is in. With `when` false it says nothing. */
export function ScrollScope({ at, when = true, children }: { at: React.RefObject<FieldScroller>; when?: boolean; children: React.ReactNode }): React.JSX.Element {
  const outer = useScrollersAround();
  const inside = React.useMemo(() => (when ? [at, ...outer] : outer), [at, when, outer]);
  return <ScrollScopeContext.Provider value={inside}>{children}</ScrollScopeContext.Provider>;
}

/** With `when`, what is inside stands over the page: the page's scrollers do not move it. */
export function NoScrollScope({ when, children }: { when: boolean; children: React.ReactNode }): React.JSX.Element {
  const outer = useScrollersAround();
  return <ScrollScopeContext.Provider value={when ? NONE : outer}>{children}</ScrollScopeContext.Provider>;
}

/**
 * Brings any view, a text field or not, into view in the library's scrollers
 * around the caller; `control`, the part of it that is used, when there is no
 * room for all of it.
 */
export function useRevealField(): (field: Field, control?: Field | null) => void {
  const around = useScrollersAround();
  return React.useCallback((field, control) => void revealField(field, around.map(({ current }) => current.node), control), [around]);
}

/**
 * An `onLayout` for the scroller `at`: it keeps the focused field in view when
 * the keyboard takes part of the room. The scrollers inside it and around it
 * are moved in the same go, since they can lose room in the same frame: one
 * that counts only itself scrolls past the field.
 */
export function useKeepFieldInView(at: React.RefObject<FieldScroller>): (event: LayoutChangeEvent) => void {
  const outer = useScrollersAround();
  return useLessRoom(() => void revealFocusedField([...(at.current.inside ?? []), at.current, ...outer.map(({ current }) => current)]));
}

/**
 * A `ScrollView` a form can stand in: the form scrolls it to a field, it keeps
 * the focused field in view when the keyboard takes part of its room, and the
 * first tap on a button does the button's work while the keyboard is up. What
 * the host asks for through these props it still gets.
 */
export function FieldScrollView({ ref, onFocus, onLayout, onTouchStart, onScrollBeginDrag, children, ...others }: ScrollViewProps): React.JSX.Element {
  const { at, props } = useFieldScroller();
  const onRoom = useKeepFieldInView(at);
  React.useImperativeHandle(ref, () => at.current.node as unknown as ScrollView, [at]);
  return (
    <ScrollScope at={at}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        {...hearsTaps}
        {...others}
        ref={props.ref}
        onTouchStart={(event) => {
          noteTap();
          onTouchStart?.(event);
        }}
        onScrollBeginDrag={(event) => {
          if (!others.horizontal) noteDrag();
          onScrollBeginDrag?.(event);
        }}
        onFocus={(event) => {
          props.onFocus(event);
          onFocus?.(event);
        }}
        onLayout={(event: LayoutChangeEvent) => {
          onRoom(event);
          onLayout?.(event);
        }}
      >
        {children}
      </ScrollView>
    </ScrollScope>
  );
}
