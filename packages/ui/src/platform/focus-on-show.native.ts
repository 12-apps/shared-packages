import * as React from 'react';
import { Platform, type TextInput } from 'react-native';

/** Long enough for the shown window to take the focus, which Android gives it a moment after `onShow`. */
const ANDROID_FOCUS_DELAY_MS = 100;

export interface FocusOnShow {
  fieldRef: React.RefObject<TextInput | null>;
  /** The field's own `autoFocus`. */
  autoFocus: boolean;
  /** The `Modal`'s own `onShow`. */
  onShow: () => void;
}

/**
 * THE FIELD A `Modal` OPENS ON, with the keyboard up.
 *
 * Android's `Modal` shows its window with `FLAG_NOT_FOCUSABLE` and clears it
 * after, while `autoFocus` asks for the keyboard once, as the field is
 * attached: too early, and a later `focus()` on the focused field is a no-op.
 * So on Android the field is focused after `onShow` instead.
 *
 * In a browser `autoFocus` runs before react-native-web's `Modal` notes what
 * had the focus, so closing could not give it back: the field is focused in
 * `onShow` there too, at once. On iOS `autoFocus` is enough.
 */
export function useFocusOnShow(open: boolean, wanted: boolean): FocusOnShow {
  const fieldRef = React.useRef<TextInput>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  const late = wanted && Platform.OS !== 'ios';

  // A focus still waiting when the modal closes has no field to go to.
  React.useEffect(() => () => clearTimeout(timer.current), [open]);

  const onShow = React.useCallback(() => {
    if (!late) return;
    clearTimeout(timer.current);
    if (Platform.OS === 'web') {
      fieldRef.current?.focus();
      return;
    }
    timer.current = setTimeout(() => fieldRef.current?.focus(), ANDROID_FOCUS_DELAY_MS);
  }, [late]);

  return { fieldRef, autoFocus: wanted && !late, onShow };
}
