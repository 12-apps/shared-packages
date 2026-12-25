import { focusLastTabStop, type PageElement } from './page-focus.native';
import { webKeyDown, type WebKeyEvent } from './web-keys';

/**
 * `onKeyDown` for a panel that takes the focus itself (`tabIndex` -1) inside
 * react-native-web's `Modal`: Shift+Tab from the panel goes to its last control.
 *
 * The browser sends it out of the panel, to the trap's bracket before it, and
 * the trap hands it to the first element that accepts the focus, trying each
 * box before what is inside it: the panel itself, again and again.
 */
export function panelTabWrap(): object {
  return webKeyDown((event: WebKeyEvent) => {
    if (event.key !== 'Tab' || !event.shiftKey || event.target !== event.currentTarget) return;
    if (focusLastTabStop(event.currentTarget as PageElement)) event.preventDefault();
  });
}
