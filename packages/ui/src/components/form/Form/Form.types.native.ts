import type { ViewProps } from 'react-native';

import type { FormBaseProps } from './Form.base';

export type { FormControlProps, FormFieldProps, FormLabelProps, FormMessageProps, FormVariant } from './Form.base';

/**
 * The native `Form`: the shared contract plus a react-native `View`'s own
 * props. It lays its fields out and nothing more: React Native has no form
 * element to submit, so there is no `onSubmit` here, and the screen's own
 * button calls the handler. `total-form`'s `FormContainer` is the one that submits.
 */
export type FormProps = FormBaseProps & Omit<ViewProps, keyof FormBaseProps>;
