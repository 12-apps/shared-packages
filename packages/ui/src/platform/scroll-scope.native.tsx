import * as React from 'react';
import { ScrollView, type LayoutChangeEvent } from 'react-native';

import { useFieldScroller, useLessRoom, type ScrollViewProps } from './field-scroller.native';
import { revealField, revealFocusedField, type Field, type FieldScroller } from './focused-field.native';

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

/** Brings any view, a text field or not, into view in the library's scrollers around the caller. */
export function useRevealField(): (field: Field) => void {
  const around = useScrollersAround();
  return React.useCallback((field) => void revealField(field, around.map(({ current }) => current.node)), [around]);
}

/**
 * A `ScrollView` a form can stand in: the form scrolls it to a field, it keeps
 * the focused field in view when the keyboard takes part of its room, and the
 * first tap on a button does the button's work while the keyboard is up. What
 * the host asks for through `ref`, `onFocus` and `onLayout` it still gets.
 */
export function FieldScrollView({ ref, onFocus, onLayout, children, ...others }: ScrollViewProps): React.JSX.Element {
  const { at, props } = useFieldScroller();
  const outer = useScrollersAround();
  const onRoom = useLessRoom(() => void revealFocusedField([at, ...outer].map(({ current }) => current)));
  React.useImperativeHandle(ref, () => at.current.node as unknown as ScrollView, [at]);
  return (
    <ScrollScope at={at}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        {...others}
        ref={props.ref}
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
