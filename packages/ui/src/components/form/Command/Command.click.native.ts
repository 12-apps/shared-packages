import * as React from 'react';
import { Platform, type GestureResponderEvent } from 'react-native';

import { webData } from '../../../platform/web-data';

/** How far a finger may slide, in dp, for its touch to count as a click. */
const CLICK_SLOP = 10;

/** What this file reads of the browser's events and elements: the native types hold no DOM. */
interface WebEvent {
  target: WebElement;
  key?: string;
}
interface WebElement {
  closest: (selector: string) => WebElement | null;
  addEventListener: (type: string, listener: (event: WebEvent) => void, options: { capture?: boolean; once?: boolean }) => void;
  removeEventListener: (type: string, listener: (event: WebEvent) => void, options: { capture: boolean }) => void;
}

/** Whether a part is the palette's own: one in its `children` is not. */
export const OwnPart = React.createContext(false);

/** Marks a palette's own row or clear button, for `usePaperClick`. */
export function useOwnPress(press: 'row' | 'clear'): object {
  return React.useContext(OwnPart) ? webData({ commandPress: press }) : {};
}

type Handler = (() => void) | undefined;

/**
 * Calls the handler `atPress` gives once for each click a browser makes on the
 * palette's own rows and clear button. They are `Pressable`s, which stop
 * React's click, so the paper listens to the browser's own.
 */
function hearClicks(paper: WebElement, atPress: (click: WebEvent) => Handler): () => void {
  let keyed: WebElement | null = null;
  const onKeyDown = ({ key, target }: WebEvent): void => {
    keyed = key === 'Enter' || key === ' ' ? target : null;
  };
  const onClickCapture = (click: WebEvent): void => {
    const byKey = keyed === click.target;
    keyed = null;
    if (!click.target.closest('[data-command-press]')) return;
    const onClick = atPress(click);
    // A key on a row clicks this button, and does not click the web's row.
    if (byKey && click.target.closest('[data-command-press="row"]')) return;
    // React hears a modal's events on the modal's element in the body. The call
    // waits for them, so it comes after `onSelect`, as on the web.
    const root = paper.closest('body > *') ?? paper;
    root.addEventListener('click', (event) => (event === click ? onClick?.() : undefined), { once: true });
  };
  paper.addEventListener('keydown', onKeyDown, { capture: true });
  paper.addEventListener('click', onClickCapture, { capture: true });
  return () => {
    paper.removeEventListener('keydown', onKeyDown, { capture: true });
    paper.removeEventListener('click', onClickCapture, { capture: true });
  };
}

/** Props for the paper that call `onClick` for a browser's clicks. */
function useBrowserClick(onClick: Handler): object {
  const latest = React.useRef(onClick);
  React.useLayoutEffect(() => {
    latest.current = onClick;
  }, [onClick]);
  const heard = React.useRef<WebEvent | null>(null);
  const detach = React.useRef<(() => void) | null>(null);
  const ref = React.useCallback((paper: unknown) => {
    detach.current?.();
    if (!paper) {
      detach.current = null;
      return;
    }
    detach.current = hearClicks(paper as WebElement, (click) => {
      heard.current = click;
      return latest.current;
    });
  }, []);
  // React hands up every other click, unless a child keeps it to itself.
  const fromReact = ({ nativeEvent }: { nativeEvent: WebEvent }): void => {
    if (nativeEvent !== heard.current) onClick?.();
  };
  return { ref, onClick: fromReact };
}

/**
 * `onClick` for the whole paper, the press of a row, a button or the field
 * included, as a browser's click bubbles. A device has no click, so a touch
 * that ends where it began is one; a scroll is not.
 */
export function usePaperClick(onClick: Handler): object {
  const start = React.useRef<{ x: number; y: number } | null>(null);
  const browser = useBrowserClick(onClick);
  if (Platform.OS === 'web') return browser;
  if (!onClick) return {};
  return {
    onTouchStart: ({ nativeEvent }: GestureResponderEvent) => {
      start.current = { x: nativeEvent.pageX, y: nativeEvent.pageY };
    },
    onTouchEnd: ({ nativeEvent }: GestureResponderEvent) => {
      const from = start.current;
      start.current = null;
      if (from && Math.hypot(nativeEvent.pageX - from.x, nativeEvent.pageY - from.y) <= CLICK_SLOP) onClick();
    },
    onTouchCancel: () => {
      start.current = null;
    },
  };
}
