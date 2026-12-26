import * as React from 'react';
import type { TextInput as RNTextInput } from 'react-native';

import { useShownLayer } from './focus-on-show.native';

/**
 * `focusOnMount` on a device: the field asks its `TextInput` for the focus
 * once, when the layer it is drawn in can give it the keyboard: as it mounts
 * on a page, and once its `Modal` is shown in a `ModalLayer` (`Dialog`,
 * `Drawer`, `Sheet`), the wait `useFocusOnShow` makes for Android's window
 * that is not focusable yet.
 *
 * No frame-by-frame retry, unlike the web's: React Native marks the field
 * focused inside `focus()` and ignores a second `focus()`, so a retry would
 * have to `blur()` first, and a blur drops the keyboard and tells the caller's
 * `onBlur` while the first ask is still on its way. A frame retry cannot see
 * the window that refuses, either: the field's `onFocus` comes all the same.
 */
export function useTextInputFocusOnMount(wanted: boolean, field: React.RefObject<RNTextInput | null>): void {
  const layer = useShownLayer();
  React.useEffect(() => {
    if (!wanted) return undefined;
    return layer.whenShown(() => field.current?.focus());
  }, [wanted, field, layer]);
}
