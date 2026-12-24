import * as React from 'react';

/** What a native form gives the controls inside it. */
export interface FormScope {
  /** Sends the form, as a browser does for its submit button and for Enter. */
  submit: () => void;
}

const FormScopeContext = React.createContext<FormScope | null>(null);

/**
 * Stands where the browser's `<form>` does: a `Button type="submit"` inside it
 * sends it. `null` ends it, for what the browser would draw outside the form.
 */
export const FormScopeProvider = FormScopeContext.Provider;

/** The form around the caller, or `null` outside one. */
export const useFormScope = (): FormScope | null => React.useContext(FormScopeContext);
