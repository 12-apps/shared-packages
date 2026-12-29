import * as React from 'react';
import type { GestureResponderEvent } from 'react-native';

import { createSubmitters, type FormScope } from '../../../platform/form-scope.native';

export type SubmitHandler = (event: GestureResponderEvent) => void;

/** The `onSubmit` of the `BoxForm` around a `BoxButton`; a device has no form to run it. */
export const FormSubmitContext = React.createContext<SubmitHandler | undefined>(undefined);

/**
 * What `onSend` gives the controls inside: the send itself, and Enter, which
 * the browser refuses while every submit button is off. The scope keeps its
 * identity, so a submit button tells the form of itself once.
 */
export function useSendScope(onSend: (() => void) | undefined): FormScope | null {
  const latest = React.useRef(onSend);
  React.useLayoutEffect(() => {
    latest.current = onSend;
  });
  const [scope] = React.useState((): FormScope => {
    const submit = (): void => latest.current?.();
    const { addSubmitter, enterSends } = createSubmitters();
    return {
      submit,
      addSubmitter,
      enter: () => {
        if (enterSends()) submit();
      },
    };
  });
  return onSend === undefined ? null : scope;
}

/** What a submitting `BoxButton` runs: `onSubmit` with the press, then `onSend` unless it stopped the send. */
export function submitOf(onSubmit: SubmitHandler | undefined, onSend: (() => void) | undefined): SubmitHandler | undefined {
  if (onSend === undefined) return onSubmit;
  return (event) => {
    onSubmit?.(event);
    if (!event.defaultPrevented) onSend();
  };
}
