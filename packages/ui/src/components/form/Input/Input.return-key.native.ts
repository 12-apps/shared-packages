/**
 * The native half of `onSubmit` (FUT-8746): what the person types, and the
 * keyboard's return key (`onSubmitEditing`), which submits only a bare return
 * key on a field that takes typing.
 */
import type { TextInputProps as RNTextInputProps } from 'react-native';

import type { InputProps } from './Input.types.native';
import type { FormScope } from '../../../platform/form-scope.native';
import { textChangeHandler } from '../../../platform/text-change.native';

type SubmitEditing = RNTextInputProps['onSubmitEditing'];
type OwnField = Pick<RNTextInputProps, 'readOnly' | 'editable' | 'multiline'>;

/** The caller's `onSubmit` and own `onSubmitEditing`, and whether the field takes typing. */
interface ReturnKey {
  onSubmit: (() => void) | undefined;
  /** The form around the field, for its own Enter in a `BoxForm` with `onSend`. */
  form?: FormScope | null;
  own: SubmitEditing;
  /** Disabled or loading. */
  off: boolean;
  /** The caller's own `readOnly` / `editable` / `multiline`, as given to the text input. */
  field: OwnField;
}

/**
 * A field that takes no typing submits nothing: off (disabled or loading),
 * read-only, or not editable. A device gives such a field no return key, but
 * react-native-web would still hand its Enter to `onSubmitEditing`. A
 * multiline field never submits either: its return key is a new line, even
 * when the caller's own `blurOnSubmit` would have React Native tell it.
 */
const takesNoSubmit = (off: boolean, own: OwnField): boolean =>
  off || own.readOnly === true || own.editable === false || own.multiline === true;

const MODIFIERS = ['ctrlKey', 'altKey', 'metaKey'] as const;

/**
 * react-native-web hands `onSubmitEditing` the Enter keydown itself; only a
 * bare Enter is a submit (Shift+Enter it already keeps). A device's return
 * key carries no modifier.
 */
function heldModifier(event: Parameters<NonNullable<SubmitEditing>>[0]): boolean {
  const keys: object = event.nativeEvent;
  return MODIFIERS.some((key) => Reflect.get(keys, key) === true);
}

/**
 * What the person types (`onChange`, as the web's event) and the keyboard's
 * return key: the caller's own `onSubmitEditing` first, then its `onSubmit`,
 * then the form's.
 */
export function typedAndSubmitted(
  onChange: InputProps['onChange'],
  { onSubmit, form, own, off, field }: ReturnKey,
): Pick<RNTextInputProps, 'onChange' | 'onSubmitEditing'> {
  const typed = textChangeHandler(onChange);
  const enter = form?.enter;
  if ((onSubmit === undefined && enter === undefined) || takesNoSubmit(off, field)) return { onChange: typed, onSubmitEditing: own };
  return {
    onChange: typed,
    onSubmitEditing: (event) => {
      own?.(event);
      if (heldModifier(event)) return;
      onSubmit?.();
      enter?.();
    },
  };
}
