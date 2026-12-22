/**
 * Which props make a control refuse every press, told by the control itself.
 *
 * A wrapper such as `Tooltip` has to know whether its child still takes a press,
 * and no prop name answers that: `loading` turns a `Button` off and leaves an
 * `Avatar` or a `Toggle` pressable. Each control that has a rule attaches the
 * function it turns itself off with. A child with no rule is off by `disabled`
 * alone, and so is a `memo`, `forwardRef` or host wrapper around a ruled one.
 *
 * `Symbol.for`, not a module-local symbol: the wrapper and the control can be
 * loaded from two builds of this package's entries.
 */
import type * as React from 'react';

const RULE = Symbol.for('@12-apps/ui.takes-no-press');

type Rule<P> = (props: P) => boolean;

export function setNoPressRule<P>(control: object, rule: Rule<P>): void {
  (control as Record<symbol, Rule<P>>)[RULE] = rule;
}

export function takesNoPress(element: React.ReactElement<{ disabled?: boolean }>): boolean {
  const rule = (element.type as unknown as Record<symbol, Rule<object> | undefined>)[RULE];
  return element.props.disabled === true || rule?.(element.props) === true;
}
