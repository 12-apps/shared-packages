import * as React from 'react';

import { useFormContext } from './FormContext';
import type { FormErrorSnackbarProps } from './total-form.base';
import { EN_US_FORM_ERROR_SNACKBAR_LABELS } from '../../../copy/en-US.form-error-snackbar';
import type { InlineLevel } from '../../../platform/inline-level';
import { Toast } from '../../feedback/Toast/Toast.native';

/** The native `FormErrorSnackbar`: the web's, on the native `Toast`, which says the message as it appears. */
export function FormErrorSnackbar({ message = EN_US_FORM_ERROR_SNACKBAR_LABELS.message, show }: FormErrorSnackbarProps): React.JSX.Element | null {
  const { errors } = useFormContext();
  if (show === false || !Object.values(errors).some(Boolean)) return null;
  return <Toast dataTestId="total-form-error-snackbar" variant="error" message={message} closable={false} />;
}

(FormErrorSnackbar as InlineLevel).inlineLevel = false;
