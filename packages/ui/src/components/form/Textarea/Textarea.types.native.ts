import type { TextInputProps as RNTextInputProps } from 'react-native';

import type { TextareaSharedProps } from './Textarea.base';
import type { TextChangeEvent } from '../../../platform/text-change.native';

export type { TextareaSharedProps } from './Textarea.base';

/** `resizable` drags a corner and `rich` mounts a DOM editor: neither has a native build. */
export type TextareaVariant = 'default' | 'autosize';

/**
 * The native `Textarea`: the shared contract, and the field props a shared
 * screen passes.
 *
 * A closed list, where the native `Input` takes any `TextInput` prop. The box
 * counts its height in lines, and several of those props (`numberOfLines`,
 * `scrollEnabled`, `allowFontScaling`, `style`) would silently break the count.
 */
export type TextareaProps = TextareaSharedProps &
  Pick<
    RNTextInputProps,
    | 'aria-label'
    | 'autoFocus'
    | 'defaultValue'
    | 'id'
    | 'maxLength'
    | 'onBlur'
    | 'onFocus'
    | 'placeholder'
    | 'readOnly'
    | 'testID'
    | 'value'
  > & {
    /** `autosize` is the one that stops growing at `maxRows`. */
    variant?: TextareaVariant;
    disabled?: boolean;
    required?: boolean;
    /** Answers `event.target.value`, as the web's does, and React Native's `event.nativeEvent.text`. */
    onChange?: (event: TextChangeEvent) => void;
    'aria-describedby'?: string;
  };
