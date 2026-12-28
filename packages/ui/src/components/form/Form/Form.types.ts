import type { FormHTMLAttributes, ReactNode } from 'react';

import type { FormBaseProps } from './Form.base';

export type { FormControlProps, FormFieldProps, FormLabelProps, FormMessageProps, FormVariant } from './Form.base';

export interface FormProps extends FormBaseProps, FormHTMLAttributes<HTMLFormElement> {
  children: ReactNode;
}
