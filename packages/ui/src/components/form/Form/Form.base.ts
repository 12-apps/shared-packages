import type { ReactNode } from 'react';

/**
 * THE CONTRACT BOTH RENDERERS HONOUR: no MUI and no react-native here, because
 * this file ships in both declaration outputs. See `Button.base.ts`.
 */
export type FormVariant = 'vertical' | 'horizontal' | 'inline' | 'stepped';

export interface FormBaseProps {
  variant?: FormVariant;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
  spacing?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  children: ReactNode;
  dataTestId?: string;
}

export interface FormFieldProps {
  name: string;
  label?: string;
  required?: boolean;
  error?: string;
  helperText?: string;
  children: ReactNode;
  dataTestId?: string;
}

export interface FormLabelProps {
  required?: boolean;
  error?: boolean;
  children: ReactNode;
  htmlFor?: string;
  dataTestId?: string;
}

export interface FormControlProps {
  error?: boolean;
  fullWidth?: boolean;
  children: ReactNode;
  dataTestId?: string;
}

export interface FormMessageProps {
  error?: boolean;
  children: ReactNode;
  dataTestId?: string;
  /**
   * The message's element id. Point the control's `aria-describedby` at it, so
   * a screen reader says why the field is invalid, not only that it is.
   */
  id?: string;
}
