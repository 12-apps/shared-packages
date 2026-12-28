import type React from 'react';
import type {
  GestureResponderEvent,
  StyleProp,
  TextInput as RNTextInput,
  TextInputProps as RNTextInputProps,
  TextStyle,
  ViewStyle,
} from 'react-native';

import type { InputBaseProps } from './Input.base';
import type { TextChangeEvent } from '../../../platform/text-change.native';

export type { InputBaseProps, InputSize, InputTone, InputVariant } from './Input.base';

/**
 * The native `Input`: the shared contract, plus a react-native `TextInput`'s
 * own props — `value`, `onChangeText`, `keyboardType`, `selection` and the
 * rest — where the contract does not already name them.
 *
 * `onClick` keeps its web name so a shared screen does not have to know which
 * renderer it is on, and `onPress` is accepted too; both fire when the field is
 * pressed. `style` reaches the box the border is drawn on, which is what `sx`
 * dresses on the web; `inputStyle` reaches the `TextInput` inside it.
 *
 * `onChange` answers `event.target.value`, as the web's does, as well as React
 * Native's `event.nativeEvent.text`; `onChangeText` still hands the text alone.
 */
export type InputProps = InputBaseProps &
  Omit<RNTextInputProps, keyof InputBaseProps | 'style' | 'onChange'> & {
    onChange?: (event: TextChangeEvent) => void;
    onClick?: (event: GestureResponderEvent) => void;
    onPress?: (event: GestureResponderEvent) => void;
    style?: StyleProp<ViewStyle>;
    /** The busy spinner's accessible name; defaults to the labels pack's `loading`. */
    loadingLabel?: string;
    inputStyle?: StyleProp<TextStyle>;
    /** The ids of the `FormMessage`s in the same `FormField` or `FormControl` that the field reads as its hint. */
    'aria-describedby'?: string;
    /** A handle on the `TextInput`, the web `inputRef`'s twin; `ref` reaches it too. */
    inputRef?: React.Ref<RNTextInput>;
  };
