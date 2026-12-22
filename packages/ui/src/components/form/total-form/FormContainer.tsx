'use client';

import type { ValidatorSchema } from '@12-apps/forms-core';
import React, { useCallback, useEffect, useRef } from 'react';

import { Form } from '../Form';
import { FormHoldScope } from '../FormHold/FormHold';

import { FormContext } from './FormContext';
import { focusFirstInvalid } from './focus-first-invalid';
import { useFormState } from './use-form-state';
import type { FormSubmitHelpers } from './use-form-state';

export type { FormSubmitHelpers } from './use-form-state';

/** Props for {@link FormContainer}. */
export interface FormContainerProps<T extends Record<string, string>> {
  /** Initial value for every field, keyed by field name. */
  initialValues: T;
  /** Per-field validators run on submit. Omit to skip validation. */
  schema?: ValidatorSchema<T>;
  /**
   * Called with the validated values once the form passes validation. Receives
   * {@link FormSubmitHelpers} so it can highlight fields on a server failure.
   */
  onSubmit: (values: T, helpers: FormSubmitHelpers) => void | Promise<void>;
  /** Field components, the submit button, and the error snackbar. */
  children: React.ReactNode;
  /** Test id applied to the underlying `<form>`. Defaults to `total-form`. */
  dataTestId?: string;
}

/**
 * Stateful, domain-agnostic form container ported from the gym-app
 * `total-form`. Holds values/errors/submitting in {@link FormContext}, runs the
 * field validators from `@12-apps/forms-core` on submit, and only calls
 * `onSubmit` with the validated values when no field errors remain. Uses no
 * zod and no react-hook-form.
 *
 * It is also a form HOLD scope (`useFormHold` / `useFormBusy`): while any field
 * holds it — a photo still uploading — the fields and the submit are held and
 * the submit handler returns without calling `onSubmit`, so neither
 * `requestSubmit()` nor a keyboard shortcut can get past it.
 *
 * A REFUSED submit takes the person to the problem: when client validation
 * fails, or `onSubmit` hands `setFieldErrors` an error, the first invalid field
 * in DOM order is focused and scrolled into view (no smooth scroll under
 * `prefers-reduced-motion`). A submit that passes moves nothing, and neither
 * does the context's own `setFieldErrors`, which a field may call while the
 * person types.
 *
 * @typeParam T - The form's value shape (a record of string fields).
 */
export function FormContainer<T extends Record<string, string>>({
  initialValues,
  schema,
  onSubmit,
  children,
  dataTestId = 'total-form',
}: FormContainerProps<T>): React.ReactElement {
  const { hold, contextValue, submit, refusals } = useFormState({ initialValues, schema, onSubmit });
  const { busy } = hold;
  const formRef = useRef<HTMLFormElement | null>(null);

  // A refused submit bumps `refusals`; the effect runs once the errors are rendered.
  useEffect(() => {
    if (refusals > 0) focusFirstInvalid(formRef.current);
  }, [refusals]);

  const handleSubmit = useCallback(
    async (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (busy) return;
      formRef.current = event.currentTarget;
      await submit();
    },
    [busy, submit],
  );

  return (
    <FormHoldScope value={hold}>
      <FormContext.Provider value={contextValue}>
        <Form dataTestId={dataTestId} onSubmit={handleSubmit} noValidate aria-busy={busy || undefined}>
          {children}
        </Form>
      </FormContext.Provider>
    </FormHoldScope>
  );
}
