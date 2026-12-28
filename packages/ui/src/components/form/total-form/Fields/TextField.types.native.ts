import type { TextInput, TextInputProps } from 'react-native';

import type { InputProps } from '../../Input/Input.types.native';

/** The keys the field answers for itself: refused by the type, and dropped at runtime. */
type FieldOwned = 'id' | 'value' | 'defaultValue' | 'onChange' | 'onChangeText' | 'placeholder' | 'testID';

/** The `TextInput`'s own props {@link TextFieldProps} lets a caller set (see `inputProps`). */
export type TextFieldInputProps = Omit<TextInputProps, FieldOwned> &
  Pick<InputProps, 'disabled' | 'required' | 'aria-describedby'> & { ref?: React.Ref<TextInput> };

/** Props for the `total-form` `TextField`. */
export interface TextFieldProps {
  /** Field name; also the key into the form's values/errors. */
  name: string;
  /** Optional visible label rendered above the input. */
  label?: string;
  /** The web's input type (e.g. `email`, `password`), which picks the keyboard. Defaults to `text`. */
  type?: string;
  /** Placeholder shown when the field is empty. */
  placeholder?: string;
  /**
   * What the keyboard may offer to fill in. Pass `off` for somebody else's
   * data, `new-password` for a secret the password manager must not fill. An
   * `inputProps.autoComplete` wins over this one.
   */
  autoComplete?: TextInputProps['autoComplete'];
  /**
   * The `TextInput`'s own props: `autoCapitalize`, `maxLength`, `multiline`,
   * `enterKeyHint`, `style`… What the field owns (its value, its placeholder and
   * the `total-form-field-<name>` test id) is not overridable here. An
   * `onSubmitEditing` of the caller's runs before the form's own.
   */
  inputProps?: TextFieldInputProps;
}
