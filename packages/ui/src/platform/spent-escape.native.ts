import * as React from 'react';

import type { WebKeyEvent } from './web-keys';
import { webKeyDownCapture, webKeyUp } from './web-keys';

/**
 * For what holds something that Escape closes, and where the focus goes next:
 * the thing closes when the key goes down, react-native-web's `Modal` when it
 * comes up, and that would be a second answer to one press. A held key's
 * repeats are the same press; a new one is not, even when the last release went
 * to another window.
 */
export function useSpentEscape(open: boolean): object {
  const spent = React.useRef(false);
  return {
    ...webKeyDownCapture(({ key, repeat }: WebKeyEvent) => {
      if (key === 'Escape') spent.current = open || (repeat === true && spent.current);
    }),
    ...webKeyUp((event) => {
      if (event.key !== 'Escape' || !spent.current) return;
      spent.current = false;
      event.stopPropagation();
    }),
  };
}
