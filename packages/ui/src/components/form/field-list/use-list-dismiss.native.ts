import * as React from 'react';
import { Platform } from 'react-native';

import type { WebKeyEvent } from '../../../platform/web-keys';
import { webKeyDownCapture, webKeyUp } from '../../../platform/web-keys';
import { useEscapeKey } from '../../utility/TopLayer/TopLayer.native';
import { PortalContext } from '../../utility/Portal/portal-store.native';

interface Dismissal {
  /** For the field and for the list: a touch in either is not one outside. */
  onTouchStart: () => void;
  /** For what holds the field. */
  escapeKeys: object;
  /** For the field and for the list: VoiceOver's own gesture to leave, unset while there is nothing to leave. */
  onAccessibilityEscape: (() => void) | undefined;
}

/**
 * Every way out of an open list that the field itself does not hear. Back
 * closes the list before the page or the dialog under it, and a touch anywhere
 * else under the host closes it and still does what it was for.
 */
export function useListDismiss(open: boolean, onDismiss: () => void): Dismissal {
  const host = React.useContext(PortalContext);
  const dismiss = React.useRef(onDismiss);
  dismiss.current = onDismiss;
  const inside = React.useRef(false);

  React.useEffect(() => {
    if (!open || host === null) return undefined;
    inside.current = false;
    const leaveTouches = host.onTouch(() => {
      if (!inside.current) dismiss.current();
      inside.current = false;
    });
    const leaveDismissers = host.addDismisser(() => dismiss.current());
    return () => {
      leaveTouches();
      leaveDismissers();
    };
  }, [open, host]);
  // A browser has no Back, and react-native-web logs an error when it is listened for.
  useEscapeKey(onDismiss, { active: open && Platform.OS !== 'web' });

  // The field closes the list when Escape goes down. react-native-web's `Modal`
  // closes when it comes up, and that would be a second answer to one press.
  const spent = React.useRef(false);
  const escapeKeys = {
    ...webKeyDownCapture(({ key }: WebKeyEvent) => {
      if (key === 'Escape') spent.current = open || spent.current;
    }),
    ...webKeyUp((event) => {
      if (event.key !== 'Escape' || !spent.current) return;
      spent.current = false;
      event.stopPropagation();
    }),
  };
  const onTouchStart = React.useCallback(() => {
    inside.current = true;
  }, []);
  return { onTouchStart, escapeKeys, onAccessibilityEscape: open ? onDismiss : undefined };
}
