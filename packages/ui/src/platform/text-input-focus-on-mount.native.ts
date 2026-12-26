import * as React from 'react';
import type { TextInput as RNTextInput } from 'react-native';

/**
 * `focusOnMount` on a device: the field asks its `TextInput` for the focus
 * once, as it mounts.
 *
 * No frame-by-frame retry, unlike the web's: React Native marks the field
 * focused inside `focus()` and ignores a second `focus()`, so a retry would
 * have to `blur()` first, and a blur drops the keyboard and tells the caller's
 * `onBlur` while the first ask is still on its way.
 */
export function useTextInputFocusOnMount(wanted: boolean, field: React.RefObject<RNTextInput | null>): void {
  React.useEffect(() => {
    if (!wanted) return;
    field.current?.focus();
  }, [wanted, field]);
}
