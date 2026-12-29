'use client';

import React from 'react';

import { Toast } from '../../feedback/Toast';
import { useFormContext } from './FormContext';
import type { FormErrorSnackbarProps } from './total-form.base';
import { EN_US_FORM_ERROR_SNACKBAR_LABELS } from '../../../copy/en-US/form-error-snackbar';

export type { FormErrorSnackbarProps } from './total-form.base';

/**
 * Surfaces form-level validation failures. Thin wrapper over the existing
 * `@12-apps/ui` `Toast`: renders nothing while the form is valid and shows an
 * error toast (testid `total-form-error-snackbar`) once any field has an error,
 * unless `show` is `false`.
 */
export function FormErrorSnackbar({
  message = EN_US_FORM_ERROR_SNACKBAR_LABELS.message,
  show,
}: FormErrorSnackbarProps): React.ReactElement | null {
  const { errors } = useFormContext();
  const hasErrors = Object.values(errors).some(Boolean);

  if (!hasErrors || show === false) return null;

  return (
    <Toast
      dataTestId="total-form-error-snackbar"
      variant="error"
      message={message}
      closable={false}
    />
  );
}
