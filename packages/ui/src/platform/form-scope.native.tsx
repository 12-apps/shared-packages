import * as React from 'react';
import type { NativeSyntheticEvent } from 'react-native';

/** What a native form gives the controls inside it. */
export interface FormScope {
  /** Sends the form, as a browser does for its submit button and for Enter, with the press or the key that asks for it. */
  submit(event: NativeSyntheticEvent<unknown>): void;
  /** Tells the form of a submit button and whether it is off now; what it answers takes the button away. */
  addSubmitter?: (off: boolean) => () => void;
  /** Enter in a plain `Input`. A form that moves from field to field by itself leaves it out. */
  enter?(event: NativeSyntheticEvent<unknown>): void;
}

/** The submit buttons of one form. As in a browser, Enter sends a form with submit buttons only through one that is on. */
export function createSubmitters(): { addSubmitter: (off: boolean) => () => void; enterSends: () => boolean } {
  const submitters = new Set<{ off: boolean }>();
  return {
    addSubmitter: (off) => {
      const button = { off };
      submitters.add(button);
      return () => void submitters.delete(button);
    },
    enterSends: () => submitters.size === 0 || [...submitters].some(({ off }) => !off),
  };
}

const FormScopeContext = React.createContext<FormScope | null>(null);

/**
 * Stands where the browser's `<form>` does: a `Button type="submit"` inside it
 * sends it. `null` ends it, for what the browser would draw outside the form.
 */
export const FormScopeProvider = FormScopeContext.Provider;

/** The form around the caller, or `null` outside one. */
export const useFormScope = (): FormScope | null => React.useContext(FormScopeContext);

/** The form a submit button sends, which it tells of itself; `null` for any other button. */
export function useSubmitterScope(submits: boolean, off: boolean): FormScope | null {
  const around = useFormScope();
  const form = submits ? around : null;
  React.useEffect(() => form?.addSubmitter?.(off), [form, off]);
  return form;
}
