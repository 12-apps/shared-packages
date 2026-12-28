import type { StyleProp, TextInputProps, TextStyle } from 'react-native';

import type { TextChangeEvent } from '../../../platform/text-change.native';
import type { BoxBaseProps } from '../Box/Box.base';
import type { WithCorner } from '../Box/Box.types.native';
import type { BoxOnlyProps } from '../fixed-element.native';

/** The `type` values a text field can be; a device has no other input. */
export type BoxInputTextType = 'text' | 'search' | 'email' | 'tel' | 'url' | 'number' | 'password';

/**
 * The native `BoxInput`: the neutral `Box` props and a `TextInput`'s own, for
 * text only. `type` refuses `color`, `range`, `radio`, `checkbox`, `file`,
 * `date` and every other: draw `Slider`, `RadioGroup`, `Checkbox`… there.
 */
export interface BoxInputProps
  extends Omit<WithCorner<BoxBaseProps>, BoxOnlyProps | 'children'>,
    Omit<TextInputProps, keyof BoxBaseProps | 'style' | 'onChange'> {
  type?: BoxInputTextType;
  disabled?: boolean;
  required?: boolean;
  /** `event.target.value`, as the web's, beside React Native's `event.nativeEvent.text`. */
  onChange?: (event: TextChangeEvent) => void;
  style?: StyleProp<TextStyle>;
}
