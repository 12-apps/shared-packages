'use client';

import { validateFields } from '@12-apps/forms-core';
import type { ValidatorSchema } from '@12-apps/forms-core';
import { useCallback, useMemo, useState } from 'react';

import { useFormHoldRoot } from '../FormHold/FormHold';
import type { FormHoldContextValue } from '../FormHold/FormHold';

import type { SetFieldErrors, TotalFormContextValue } from './FormContext';

/** Imperative helpers handed to a form's `onSubmit`. */
export interface FormSubmitHelpers {
  /**
   * Set (highlight) per-field error messages after a submit — e.g. mapping a
   * server failure back to the exact offending field. Pass `{}` to clear. Each
   * error auto-clears when the user edits that field. When the map holds an
   * error, focus moves to the first invalid field, as on a refused submit.
   */
  setFieldErrors: (errors: Record<string, string | undefined>) => void;
}

export interface FormStateOptions<T extends Record<string, string>> {
  /** Initial value for every field, keyed by field name. */
  initialValues: T;
  /** Per-field validators run on submit. Omit to skip validation. */
  schema?: ValidatorSchema<T>;
  /** Called with the values once they pass validation. */
  onSubmit: (values: T, helpers: FormSubmitHelpers) => void | Promise<void>;
}

export interface FormState {
  /** The form's hold scope: what `FormHoldScope` provides, and its own `busy`. */
  hold: FormHoldContextValue;
  /** What `FormContext` provides to the fields and the submit. */
  contextValue: TotalFormContextValue;
  /** Validates, then runs `onSubmit`. Does nothing while the form is held. */
  submit: () => Promise<void>;
  /**
   * How many submits were refused with a field error, by validation or by
   * `onSubmit`'s `setFieldErrors`. It grows once per refusal, so an effect on
   * it can take the person to the first invalid field.
   */
  refusals: number;
}

/**
 * The state and validation behind `FormContainer`, with no event, no DOM and no
 * renderer, so the web and the native form read one file. Each renderer adds
 * its own submit event and moves focus its own way.
 */
export function useFormState<T extends Record<string, string>>({
  initialValues,
  schema,
  onSubmit,
}: FormStateOptions<T>): FormState {
  const [values, setValues] = useState<T>(initialValues);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [submitting, setSubmitting] = useState(false);
  const [refusals, setRefusals] = useState(0);
  const hold = useFormHoldRoot();
  const { busy } = hold;

  const setFieldValue = useCallback<TotalFormContextValue['setFieldValue']>((name, value) => {
    setValues((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  }, []);

  const setFieldErrors = useCallback<SetFieldErrors>((fieldErrors) => setErrors(fieldErrors), []);

  const refuseWith = useCallback<SetFieldErrors>((fieldErrors) => {
    setErrors(fieldErrors);
    if (Object.values(fieldErrors).some(Boolean)) setRefusals((n) => n + 1);
  }, []);

  const submit = useCallback(async () => {
    if (busy) return;
    const nextErrors = schema ? validateFields(values, schema) : {};
    refuseWith(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;

    setSubmitting(true);
    try {
      // Replace the error map so the helper's contract holds: passing `{}`
      // clears, and a later field-less failure can't leave a stale highlight.
      // `onSubmit` only runs once client validation passes, so there are no
      // client errors here to preserve.
      await onSubmit(values, { setFieldErrors: refuseWith });
    } finally {
      setSubmitting(false);
    }
  }, [busy, onSubmit, refuseWith, schema, values]);

  const contextValue = useMemo<TotalFormContextValue>(
    () => ({ values, errors, submitting, setFieldValue, setFieldErrors }),
    [errors, setFieldErrors, setFieldValue, submitting, values],
  );

  return { hold, contextValue, submit, refusals };
}
