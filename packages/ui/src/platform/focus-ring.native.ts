import * as React from 'react';
import type { FocusEvent } from 'react-native';

/**
 * Whether a focus should be drawn. A browser says which focus it was: a mouse
 * press focuses a control too, and draws no ring there. A device has no
 * `matches`, and a touch never focuses a view on it, so any focus is a
 * keyboard's.
 */
export function showsFocusRing(event: FocusEvent): boolean {
  const node = event.target as unknown as { matches?: (selector: string) => boolean };
  return typeof node.matches === 'function' ? node.matches(':focus-visible') : true;
}

/** `focused` while the control shows a ring, and the two handlers that keep it. */
export function useFocusRing() {
  const [focused, setFocused] = React.useState(false);
  return {
    focused,
    handlers: {
      onFocus: (event: FocusEvent) => setFocused(showsFocusRing(event)),
      onBlur: () => setFocused(false),
    },
  };
}
