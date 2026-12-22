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

/** A control's own answer to "do these props turn you off?". */
export interface NoPressRuled<P> {
  takesNoPressWith?: (props: P) => boolean;
}

export function takesNoPress(element: React.ReactElement<{ disabled?: boolean }>): boolean {
  const { takesNoPressWith } = element.type as unknown as NoPressRuled<object>;
  return element.props.disabled === true || takesNoPressWith?.(element.props) === true;
}
