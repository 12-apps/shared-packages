import type { InputProps } from '../Input/Input.types';
import type { NumberFieldOwnProps } from './NumberField.base';

export type { NumberFieldBaseProps, NumberFieldOwnProps } from './NumberField.base';

/**
 * What `NumberField` takes over from `Input`: the value and its change are
 * numbers here, not strings, and the element's type, keyboard and trailing
 * slot are the field's own.
 */
type OwnedInputProps =
  | 'value'
  | 'defaultValue'
  | 'onChange'
  | 'type'
  | 'inputMode'
  | 'pattern'
  | 'min'
  | 'max'
  | 'step'
  | 'endAdornment'
  | 'maxLength';

export interface NumberFieldProps extends Omit<InputProps, OwnedInputProps>, NumberFieldOwnProps {}
