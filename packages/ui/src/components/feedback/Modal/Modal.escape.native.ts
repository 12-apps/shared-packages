import * as React from 'react';
import { Platform } from 'react-native';

import type { WebKeyEvent } from '../../../platform/web-keys';

/** The window, typed structurally: the native program is checked without the DOM lib. */
interface KeyWindow {
  addEventListener: (type: 'keyup', listener: (event: WebKeyEvent) => void, capture: boolean) => void;
  removeEventListener: (type: 'keyup', listener: (event: WebKeyEvent) => void, capture: boolean) => void;
}

function webWindow(): KeyWindow | undefined {
  return Platform.OS === 'web' ? (globalThis as { window?: KeyWindow }).window : undefined;
}

/**
 * ESCAPE FROM THE FIRST FRAME, ON THE WEB (FUT-8469).
 *
 * The panel is the dialog from the first render, but react-native-web's own
 * Escape listener drops every key until `onShow` has made the modal active.
 * That takes a commit made from a passive effect: one scheduler task later in
 * a browser, and never for an animated modal until its animation ends. An
 * Escape pressed in that gap was lost.
 *
 * Until the modal is shown, this listener takes Escape instead. It listens on
 * the window in the capture phase, so the key never reaches the listener of a
 * modal already open under this one. A persistent modal swallows the key and
 * stays open, as react-native-web's does once active. The listener hands over
 * in a passive effect of the commit that shows the modal. React runs a child's
 * passive effects before its parent's, so react-native-web's listener is
 * already active by then, and one Escape never closes the modal twice.
 *
 * On a device, `onRequestClose` takes Back from the first frame, and this does
 * nothing.
 */
export function useEscapeUntilShown(open: boolean, shown: boolean, dismiss: (() => void) | undefined): void {
  const dismissRef = React.useRef(dismiss);
  const handedOver = React.useRef(false);

  React.useLayoutEffect(() => {
    dismissRef.current = dismiss;
  });

  React.useLayoutEffect(() => {
    const target = webWindow();
    if (!open || !target) return undefined;
    handedOver.current = false;
    const onKeyUp = (event: WebKeyEvent): void => {
      if (handedOver.current || event.key !== 'Escape') return;
      event.stopPropagation();
      dismissRef.current?.();
    };
    target.addEventListener('keyup', onKeyUp, true);
    return () => target.removeEventListener('keyup', onKeyUp, true);
  }, [open]);

  React.useEffect(() => {
    if (open && shown) handedOver.current = true;
  }, [open, shown]);
}
