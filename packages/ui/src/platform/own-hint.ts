/**
 * What a control says of itself as its hint, told by the control.
 *
 * A wrapper such as `Tooltip` is read in place of a control that is off, and
 * hands a control that is on its hint, so either way it must not stand over the
 * control's own words. A control with no rule says them in `accessibilityHint`.
 * Written on the control as `takesNoPressWith` is, and for the same reasons.
 */
import type * as React from 'react';

export interface HintRuled<P> {
  /** For a control with a hint prop of its own besides `accessibilityHint`. */
  ownHintWith?: (props: P) => string | undefined;
  /** Text the control shows that describes it: it is read first, and the wrapper's words after it. */
  describingTextWith?: (props: P) => string | undefined;
}

export function ownHint(element: React.ReactElement<{ accessibilityHint?: string }>): string | undefined {
  const { ownHintWith } = element.type as unknown as HintRuled<object>;
  return ownHintWith === undefined ? element.props.accessibilityHint : ownHintWith(element.props);
}

export function describingText(element: React.ReactElement): string | undefined {
  const { describingTextWith } = element.type as unknown as HintRuled<object>;
  return describingTextWith?.(element.props as object);
}
