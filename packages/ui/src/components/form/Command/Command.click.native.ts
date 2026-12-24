import * as React from 'react';

import { webKeyDown } from '../../../platform/aria';

/**
 * In a browser, the palette's `onClick` for its own rows and clear button: a
 * `Pressable` stops its click before the paper hears it. Nothing in `children`
 * gets it, and nothing on a device, where the paper hears the touch.
 */
export const OwnClickContext = React.createContext<(() => void) | undefined>(undefined);

/** The press of a row: `onSelect`, then the palette's `onClick`. */
export function useRowPress(onSelect: (() => void) | undefined): object {
  const onClick = React.useContext(OwnClickContext);
  const keyed = React.useRef(false);
  if (!onClick) return { onPress: () => onSelect?.() };
  return {
    // A key on a row clicks this button, and does not click the web's row.
    ...webKeyDown(({ key }) => {
      keyed.current = key === 'Enter' || key === ' ';
    }),
    onPress: ({ nativeEvent }: { nativeEvent: { detail: number } }) => {
      // A mouse's click counts from 1, so a key that made no click cannot hide it.
      const byKey = keyed.current && nativeEvent.detail === 0;
      keyed.current = false;
      onSelect?.();
      if (!byKey) onClick();
    },
  };
}
