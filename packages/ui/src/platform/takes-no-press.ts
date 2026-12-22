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

/** A control's own answer to "do these props turn you off?". */
export interface NoPressRuled<P> {
  takesNoPressWith?: (props: P) => boolean;
  /**
   * The role and state the control is read with, for a wrapper that is read in
   * its place while it is off. Only a control that is more than a button has one.
   */
  readsWhenOffAs?: (props: P) => Pick<PressableProps, 'role' | 'aria-checked'>;
  /**
   * For a control that is not off but lays something over itself, which takes
   * every pointer. A keyboard still presses it, so it is never marked as off.
   */
  coversPointerWith?: (props: P) => boolean;
}

export function takesNoPress(element: React.ReactElement<{ disabled?: boolean }>): boolean {
  const { takesNoPressWith } = element.type as unknown as NoPressRuled<object>;
  return element.props.disabled === true || takesNoPressWith?.(element.props) === true;
}

export function readsWhenOffAs(element: React.ReactElement): Pick<PressableProps, 'role' | 'aria-checked'> | undefined {
  const ruled = element.type as unknown as NoPressRuled<object>;
  return ruled.readsWhenOffAs?.(element.props as object);
}

export function coversPointer(element: React.ReactElement): boolean {
  const ruled = element.type as unknown as NoPressRuled<object>;
  return ruled.coversPointerWith?.(element.props as object) === true;
}
