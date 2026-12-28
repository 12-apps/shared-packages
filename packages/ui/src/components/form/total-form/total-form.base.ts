import type { ValidatorSchema } from '@12-apps/forms-core';
import type React from 'react';

import type { FormSubmitHelpers } from './use-form-state';
import type { ButtonProgress } from '../Button/Button.base';

/** THE PROPS BOTH RENDERERS TAKE: no MUI and no react-native here. */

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

/** Props for {@link FormErrorSnackbar}. */
export interface FormErrorSnackbarProps {
  /** Message shown when the form has field errors. */
  message?: string;
  /**
   * When given, the snackbar renders only while this is true AND the form has
   * errors (a caller shows it after a failed submit, not while a step form is
   * still being filled). Omit for the default: shown whenever errors exist.
   */
  show?: boolean;
}

/** Props for {@link SubmitButton}. */
export interface SubmitButtonProps {
  /** Button label. */
  children: React.ReactNode;
  /** Test id; defaults to `total-form-submit`. Override when a page renders more than one form. */
  dataTestId?: string;
  /** Disables the button on top of the form's own `submitting` state. */
  disabled?: boolean;
  /**
   * Id of the element that says why the button is disabled; set as
   * `aria-describedby` so a screen reader reads the reason with the button.
   */
  describedBy?: string;
  /**
   * Turns the button into the bar of what the form waits for (`Button`'s
   * `progress`): it fills behind `progress.label`, stays focusable, and a press
   * submits nothing.
   */
  progress?: ButtonProgress;
}
