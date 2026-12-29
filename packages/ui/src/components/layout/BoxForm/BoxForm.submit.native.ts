import * as React from 'react';
import type { GestureResponderEvent } from 'react-native';

import { createSubmitters, useFormScope, useSubmitterScope, type FormScope } from '../../../platform/form-scope.native';

export type SubmitHandler = (event: GestureResponderEvent) => void;

/** What a `BoxForm` gives the `BoxButton`s in it. */
interface BoxFormSubmit {
  /** `onSubmit`, then `onSend`; a device has no form to run them. */
  submit?: SubmitHandler;
  /** The form this very `BoxForm` opened; `null` without `onSend`. */
  scope: FormScope | null;
}

export const FormSubmitContext = React.createContext<BoxFormSubmit>({ scope: null });

/** What sending runs: `onSubmit` with the press, then `onSend` unless it stopped the send. */
function submitOf(onSubmit: SubmitHandler | undefined, onSend: (() => void) | undefined): SubmitHandler | undefined {
  if (onSend === undefined) return onSubmit;
  return (event) => {
    onSubmit?.(event);
    if (!event.defaultPrevented) onSend();
  };
}

/**
 * What the form gives the controls inside: the send itself, and Enter, which
 * the browser refuses while every submit button is off. The scope keeps its
 * identity, so a submit button tells the form of itself once.
 */
export function useBoxFormSubmit(onSubmit: SubmitHandler | undefined, onSend: (() => void) | undefined): BoxFormSubmit {
  const submit = submitOf(onSubmit, onSend);
  const latest = React.useRef<Partial<Pick<FormScope, 'submit'>>>({ submit });
  React.useLayoutEffect(() => {
    latest.current = { submit };
  });
  const [scope] = React.useState((): FormScope => {
    const { addSubmitter, enterSends } = createSubmitters();
    return {
      submit: (event) => latest.current.submit?.(event),
      addSubmitter,
      enter: (event) => {
        if (enterSends()) latest.current.submit?.(event);
      },
    };
  });
  return { submit, scope: onSend === undefined ? null : scope };
}

/**
 * What a `BoxButton` that submits runs, or nothing for one that does not. It
 * counts among the submit buttons of the form its own `BoxForm` opened, and of
 * no other: a button that sends nothing there must not hold its Enter. Under
 * an overlay or another form it is out of that form, as in a browser.
 */
export function useBoxFormButton(submits: boolean, off: boolean): SubmitHandler | undefined {
  const { submit, scope } = React.useContext(FormSubmitContext);
  const inside = useFormScope() === scope;
  useSubmitterScope(submits && inside, off);
  return submits && (scope === null || inside) ? submit : undefined;
}
