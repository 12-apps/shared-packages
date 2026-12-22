import * as React from 'react';
import { Platform } from 'react-native';

type Inline = 'overflowX' | 'overflowY' | 'paddingRight';

/** The part of a browser this file uses; React Native's own types have none of it. */
interface Element {
  style: Record<Inline, string>;
  clientWidth: number;
}
interface Browser {
  document: { body: Element; documentElement: Element };
  innerWidth: number;
  getComputedStyle: (element: Element) => Record<Inline, string>;
}

let locks = 0;
let unlock: () => void = () => undefined;

/**
 * Stops the document where it is. The window scrolls by `body`'s overflow
 * unless `html` has one of its own, so the one in charge is hidden; `body`
 * keeps the room the scrollbar took, so nothing under the layer changes width.
 */
function lockDocument(browser: Browser): () => void {
  const { body, documentElement: html } = browser.document;
  const inCharge = browser.getComputedStyle(html).overflowY === 'visible' ? body : html;
  const { overflowX, overflowY } = inCharge.style;
  const { paddingRight } = body.style;
  const scrollbar = browser.innerWidth - html.clientWidth;
  if (scrollbar > 0) {
    body.style.paddingRight = `${Number.parseFloat(browser.getComputedStyle(body).paddingRight) + scrollbar}px`;
  }
  Object.assign(inCharge.style, { overflowX: 'hidden', overflowY: 'hidden' });
  return () => {
    Object.assign(inCharge.style, { overflowX, overflowY });
    body.style.paddingRight = paddingRight;
  };
}

/**
 * Keeps the page under an open layer from scrolling, as MUI's `Modal` does on
 * the web: react-native-web's leaves the document free, and what the layer drew
 * beside a field would stay behind when the field moved. The first layer to
 * open locks and the last one to close gives the document back. A device has no
 * document: nothing happens there.
 */
export function usePageLock(active: boolean): void {
  React.useEffect(() => {
    if (!active || Platform.OS !== 'web') return undefined;
    if (locks === 0) unlock = lockDocument(globalThis as unknown as Browser);
    locks += 1;
    return () => {
      locks -= 1;
      if (locks === 0) unlock();
    };
  }, [active]);
}
