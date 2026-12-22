import * as React from 'react';
import type { FocusEvent } from 'react-native';

/** A mouse press focuses a link in a browser too, and draws no ring there. */
function showsFocusRing(event: FocusEvent): boolean {
  const node = event.target as unknown as { matches?: (selector: string) => boolean };
  return typeof node.matches === 'function' ? node.matches(':focus-visible') : true;
}

/** Whether a pressable shows its focus ring, and the two handlers that say so. */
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
