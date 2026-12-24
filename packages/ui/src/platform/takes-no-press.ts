/**
 * Which props make a control refuse every press, told by the control itself.
 *
 * A wrapper such as `Tooltip` has to know whether its child still takes a press,
 * and no prop name answers that: `loading` turns a `Button` off and leaves an
 * `Avatar` or a `Toggle` pressable. Each control that has a rule attaches the
 * function it turns itself off with. A child with no rule is off by `disabled`
 * alone, and so is a `memo`, `forwardRef` or host wrapper around a ruled one.
 *
 * A plain property written on the control, as `fillsRow` is: the write goes to a
 * binding the control's own module declares, so it needs no `sideEffects` entry,
 * and the name is the same in every build the wrapper and control load from.
 */
import type * as React from 'react';
import type { PressableProps } from 'react-native';

/** What a control that is off is read with, besides its name and hint. */
export type ReadWhenOff = Pick<PressableProps, 'role' | 'aria-checked' | 'aria-selected' | 'aria-busy' | 'accessibilityValue'>;

/** The value a control is read with; none for no words. */
export const readsValue = (text: string | undefined): ReadWhenOff => (text ? { accessibilityValue: { text } } : {});

/** A control's own answer to "do these props turn you off?". */
export interface NoPressRuled<P> {
  takesNoPressWith?: (props: P) => boolean;
  /**
   * The role, state and value the control is read with, for a wrapper that is
   * read in its place while it is off. Only a control that has more than a
   * button's words has one.
   */
  readsWhenOffAs?: (props: P) => ReadWhenOff;
  /**
   * For a control that is not off but lays something over itself, which takes
   * every pointer. A keyboard still presses it, so it is never marked as off.
   */
  coversPointerWith?: (props: P) => boolean;
  /**
   * The words the control shows that name it, for a wrapper that Android would
   * otherwise read as one stop with no name and leave the control as a second.
   * None where hiding the inside would lose a word or a working control.
   */
  visibleTextWith?: (props: P) => string | undefined;
  /**
   * For a text box, which keeps the touch while it is off: whether nothing in it
   * still works, so the wrapper may lie over it on a device as on the web.
   */
  coveredWhenOffWith?: (props: P) => boolean;
  /**
   * For a control a busy form holds, which no prop of its own says: whether these
   * props are ones the form holds. A wrapper reads the form and treats it as off.
   */
  heldByFormWith?: (props: P) => boolean;
  /** For a control that is off, and loading, while its `total-form` is being sent: that too is read off the form. */
  offWhileSending?: boolean;
  /** For a control that draws another one which stays on while it is off. */
  holdsOwnControlWith?: (props: P) => boolean;
}

export function takesNoPress(element: React.ReactElement<{ disabled?: boolean }>): boolean {
  const { takesNoPressWith } = element.type as unknown as NoPressRuled<object>;
  return element.props.disabled === true || takesNoPressWith?.(element.props) === true;
}

export function readsWhenOffAs(element: React.ReactElement): ReadWhenOff | undefined {
  const ruled = element.type as unknown as NoPressRuled<object>;
  return ruled.readsWhenOffAs?.(element.props as object);
}

export function coversPointer(element: React.ReactElement): boolean {
  const ruled = element.type as unknown as NoPressRuled<object>;
  return ruled.coversPointerWith?.(element.props as object) === true;
}

export function visibleText(element: React.ReactElement): string | undefined {
  const ruled = element.type as unknown as NoPressRuled<object>;
  return ruled.visibleTextWith?.(element.props as object) || undefined;
}

export function coveredWhenOff(element: React.ReactElement): boolean {
  const ruled = element.type as unknown as NoPressRuled<object>;
  return ruled.coveredWhenOffWith?.(element.props as object) === true;
}

export function holdsOwnControl(element: React.ReactElement): boolean {
  const ruled = element.type as unknown as NoPressRuled<object>;
  return ruled.holdsOwnControlWith?.(element.props as object) === true;
}

export function heldByForm(element: React.ReactElement): boolean {
  const ruled = element.type as unknown as NoPressRuled<object>;
  return ruled.heldByFormWith?.(element.props as object) === true;
}

export function offWhileSending(element: React.ReactElement): boolean {
  return (element.type as unknown as NoPressRuled<object>).offWhileSending === true;
}
