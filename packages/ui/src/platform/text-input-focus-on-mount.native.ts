import * as React from 'react';
import type { TextInput as RNTextInput } from 'react-native';

import { type FocusTarget, useFocusOnMount } from './focus-on-mount';

/**
 * Asks a `TextInput` for the focus again. React Native marks the field focused
 * inside `focus()` itself, before the device answers, and ignores a second
 * `focus()` on a field it holds as focused; so a field whose first ask the
 * device refused is let go first, or the ask never reaches the device.
 */
const askTextInputFocus = (input: RNTextInput): void => {
  if (input.isFocused()) input.blur();
  input.focus();
};

/**
 * `focusOnMount` on a device: the shared asking (`useFocusOnMount`), counting
 * the focus only when the field's own `onFocus` came, since `isFocused()` is
 * already true the moment the field asked.
 */
export function useTextInputFocusOnMount(
  wanted: boolean,
  field: React.RefObject<RNTextInput | null>,
  focusedNow: React.RefObject<boolean>,
): void {
  const asker = React.useMemo<React.RefObject<FocusTarget | null>>(
    () => ({
      get current(): FocusTarget | null {
        const input = field.current;
        return input ? { focus: () => askTextInputFocus(input) } : null;
      },
    }),
    [field],
  );
  useFocusOnMount(wanted, asker, () => focusedNow.current);
}
