import * as React from 'react';

import { FormContext } from './FormContext';
import { createFormFields, FormFieldsProvider } from './form-fields.native';
import type { FormContainerProps } from './total-form.base';
import { useFormState } from './use-form-state';
import { FieldFocusProvider } from '../../../platform/field-focus.native';
import { FormScopeProvider } from '../../../platform/form-scope.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { Form } from '../Form/Form.native';
import { FormHoldScope } from '../FormHold/FormHold';

/**
 * One submit at a time. The form is off only from the render after a press, so
 * a second press in between is refused here. A rejected `onSubmit` is left to
 * the app, as on the web, and the form is free again.
 */
function useSendOnce(submit: () => Promise<void>): () => void {
  const latest = React.useRef(submit);
  React.useLayoutEffect(() => {
    latest.current = submit;
  });
  const [send] = React.useState(() => {
    let sending = false;
    return async (): Promise<void> => {
      if (sending) return;
      sending = true;
      try {
        await latest.current();
      } finally {
        sending = false;
      }
    };
  });
  return send;
}

/**
 * The native `FormContainer`: the web's state, hold and validation. React
 * Native has no form to submit, so the form carries its own submit to the
 * `Button type="submit"` and the text fields inside it.
 *
 * A refused submit focuses the first invalid field, in the order they are drawn,
 * and scrolls it into view in the library's scrollers around it.
 */
export function FormContainer<T extends Record<string, string>>({
  initialValues,
  schema,
  onSubmit,
  children,
  dataTestId = 'total-form',
}: FormContainerProps<T>): React.JSX.Element {
  const { hold, contextValue, submit, refusals } = useFormState({ initialValues, schema, onSubmit });
  const send = useSendOnce(submit);
  const [{ fields, scope }] = React.useState(() => createFormFields(send));
  const { errors } = contextValue;
  const refused = React.useRef(refusals);

  // A refused submit bumps `refusals`; the effect runs once the errors are rendered.
  React.useEffect(() => {
    if (refused.current === refusals) return;
    refused.current = refusals;
    void fields.goToFirst((name) => Boolean(errors[name]));
  }, [refusals, errors, fields]);

  return (
    <FormHoldScope value={hold}>
      <FormContext.Provider value={contextValue}>
        <FormScopeProvider value={scope}>
          <FormFieldsProvider value={fields}>
            <FieldFocusProvider>
              <Form dataTestId={dataTestId} aria-busy={hold.busy || undefined}>
                {children}
              </Form>
            </FieldFocusProvider>
          </FormFieldsProvider>
        </FormScopeProvider>
      </FormContext.Provider>
    </FormHoldScope>
  );
}

(FormContainer as InlineLevel).inlineLevel = false;
