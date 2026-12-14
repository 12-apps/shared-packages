import type { InputProps } from '../Input/Input.types.native';
import type { NumberFieldOwnProps } from './NumberField.base';

export type { NumberFieldBaseProps, NumberFieldOwnProps } from './NumberField.base';

/** What `NumberField` takes over from the native `Input`: the value, its change, the keyboard and the end slot. */
type OwnedInputProps =
  | 'value'
  | 'defaultValue'
  | 'onChange'
  | 'onChangeText'
  | 'type'
  | 'inputMode'
  | 'keyboardType'
  | 'endAdornment'
  | 'maxLength';

/** The native `NumberField`: the shared contract on the native `Input`'s own props. */
export interface NumberFieldProps extends Omit<InputProps, OwnedInputProps>, NumberFieldOwnProps {}
