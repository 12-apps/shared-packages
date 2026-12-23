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

/** One open modal, in the order the modals opened. */
interface OpenModal {
  /** React Native's `Modal` is shown: react-native-web's listener has the key. */
  shown: boolean;
  dismiss: (() => void) | undefined;
}

/** Every open modal on the web page, the newest last. */
const openModals: OpenModal[] = [];

function onKeyUp(event: WebKeyEvent): void {
  const top = openModals[openModals.length - 1];
  if (!top || top.shown || event.key !== 'Escape') return;
  event.stopPropagation();
  top.dismiss?.();
}

function register(target: KeyWindow, modal: OpenModal): () => void {
  if (openModals.length === 0) target.addEventListener('keyup', onKeyUp, true);
  openModals.push(modal);
  return () => {
    const at = openModals.indexOf(modal);
    if (at >= 0) openModals.splice(at, 1);
    if (openModals.length === 0) target.removeEventListener('keyup', onKeyUp, true);
  };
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
 * Every open modal joins one stack, the newest on top, and one listener on the
 * window, in the capture phase, reads Escape for the whole stack. Only the top
 * modal can take the key, as react-native-web closes only its top-most modal:
 * - Not yet shown, it takes it: the key stops there, so no modal under it
 *   hears it, and the modal closes. A persistent modal swallows the key and
 *   stays open, as react-native-web's does once active.
 * - Shown, the key goes on to react-native-web. The modal is marked shown in a
 *   passive effect of the commit that shows it. React runs a child's passive
 *   effects before its parent's, so react-native-web's listener is already
 *   active by then, and one Escape never closes the modal twice.
 * A modal leaves the stack when it closes or unmounts, whether shown or not.
 *
 * On a device, `onRequestClose` takes Back from the first frame, and this does
 * nothing.
 */
export function useEscapeUntilShown(open: boolean, shown: boolean, dismiss: (() => void) | undefined): void {
  const modal = React.useRef<OpenModal>({ shown: false, dismiss });

  React.useLayoutEffect(() => {
    modal.current.dismiss = dismiss;
  });

  React.useLayoutEffect(() => {
    const target = webWindow();
    if (!open || !target) return undefined;
    modal.current.shown = false;
    return register(target, modal.current);
  }, [open]);

  React.useEffect(() => {
    if (open && shown) modal.current.shown = true;
  }, [open, shown]);
}
