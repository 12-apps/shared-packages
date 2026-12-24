import * as React from 'react';

/** What a native form gives the controls inside it. */
export interface FormScope {
  /** Sends the form, as a browser does for its submit button and for Enter. */
  submit: () => void;
  /** Tells the form of a submit button and whether it is off now; what it answers takes the button away. */
  addSubmitter?: (off: boolean) => () => void;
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
