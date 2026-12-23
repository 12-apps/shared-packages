import * as React from 'react';
import { Platform } from 'react-native';

import { onEachFrame } from './each-frame.native';

/** The part of a browser this file uses; React Native's own types have none of it. */
interface Element {
  style: {
    getPropertyValue: (name: string) => string;
    getPropertyPriority: (name: string) => string;
    setProperty: (name: string, value: string, priority: string) => void;
    removeProperty: (name: string) => void;
  };
  clientWidth: number;
  clientHeight: number;
  scrollWidth: number;
  scrollHeight: number;
}
interface Viewport {
  width: number;
  scale: number;
  dispatchEvent: (event: unknown) => void;
}
interface Browser {
  document: { body: Element; documentElement: Element };
  visualViewport?: Viewport;
  /** `scrollbarGutter` is missing where the browser does not know it. */
  getComputedStyle: (element: Element) => { overflowX: string; overflowY: string; scrollbarGutter?: string };
  Event: new (name: 'resize') => unknown;
}

let locks = 0;
let unlock: () => void = () => undefined;

/**
 * Sets these inline properties over any rule of the page's, and answers how to
 * undo it: what the element had in each, as written, with its priority.
 */
function hold({ style }: Element, value: string, names: string[]): () => void {
  const had = names.map((name) => [name, style.getPropertyValue(name), style.getPropertyPriority(name)] as const);
  for (const name of names) style.setProperty(name, value, 'important');
  return () => {
    for (const name of names) style.removeProperty(name);
    for (const [name, before, priority] of had) if (before !== '') style.setProperty(name, before, priority);
  };
}

/** The shorthand with its two sides: it reads as empty when they differ, and they do when it holds a `var()`. */
const OVERFLOW = ['overflow', 'overflow-x', 'overflow-y'];

/** The width react-native-web takes for the window's: the viewport's, which has its scrollbar out of it. */
const widthOf = ({ visualViewport, document }: Browser): number =>
  visualViewport ? visualViewport.width * visualViewport.scale : document.documentElement.clientWidth;

/**
 * Without the bar, the visual viewport counts its gutter in and says it was
 * resized, and react-native-web, which sizes the window by it, would draw a
 * dialog wider by the bar though the page is not. A `resize` listener cannot
 * be kept from hearing that, so the viewport answers without the gutter.
 */
function leaveOutGutter(viewport: Viewport, bar: number): () => void {
  const withGutter = (): number => Reflect.get(Object.getPrototypeOf(viewport) as Viewport, 'width', viewport);
  Object.defineProperty(viewport, 'width', { configurable: true, get: () => withGutter() - bar / viewport.scale });
  return () => void Reflect.deleteProperty(viewport, 'width');
}

/**
 * Stops the window where it is. It scrolls by `body`'s overflow unless `html`
 * has one of its own, so only the one in charge is hidden. A scrollbar that
 * takes room leaves the room behind as `html`'s gutter: neither the page nor
 * what is fixed over it, a dialog say, moves or widens. Its room is what the
 * window gains by hiding it: `innerWidth` is no measure, a phone's counts in
 * the page that is wider than its screen. Answers how to undo it.
 */
function lockWindow(browser: Browser): () => void {
  const { body, documentElement: html } = browser.document;
  const { overflowX, overflowY, scrollbarGutter } = browser.getComputedStyle(html);
  const inCharge = overflowX === 'visible' && overflowY === 'visible' ? body : html;
  const before = widthOf(browser);
  const undo = [hold(inCharge, 'hidden', OVERFLOW)];
  const bar = (globalThis as unknown as { innerWidth: number }).innerWidth - before;
  if (bar > 0 && scrollbarGutter !== undefined) {
    if (scrollbarGutter === 'auto') undo.push(hold(html, 'stable', ['scrollbar-gutter']));
    if (browser.visualViewport) undo.push(leaveOutGutter(browser.visualViewport, bar));
  }
  return () => undo.forEach((step) => step());
}

/** What decides whether the page has a scrollbar: the size of the window, and of what is in the page. */
const sizesOf = ({ document: { documentElement: html } }: Browser): string =>
  [html.clientWidth, html.clientHeight, html.scrollWidth, html.scrollHeight].join();

/**
 * Locks the window until the answer is called. The page can come to need a
 * scrollbar, or none, while it is locked, so its room is measured again when a
 * size that decides it is another. The browser says nothing when only that room
 * goes, and react-native-web would keep the narrower window: it is told.
 */
function keepLocked(browser: Browser): () => void {
  let undo = lockWindow(browser);
  let sizes = sizesOf(browser);
  const change = (next: () => () => void): void => {
    const before = widthOf(browser);
    undo();
    undo = next();
    sizes = sizesOf(browser);
    if (widthOf(browser) !== before) browser.visualViewport?.dispatchEvent(new browser.Event('resize'));
  };
  const stop = onEachFrame(() => {
    if (sizesOf(browser) !== sizes) change(() => lockWindow(browser));
  });
  return () => {
    stop();
    change(() => () => undefined);
  };
}

/**
 * Keeps the page from scrolling while the caller is mounted, for what is drawn
 * beside a field of the page and would be left behind by it. The first caller
 * locks and the last one to go gives the page back. A device has no page that
 * scrolls under a `Modal`: nothing happens there.
 */
export function usePageLock(): void {
  React.useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    if (locks === 0) unlock = keepLocked(globalThis as unknown as Browser);
    locks += 1;
    return () => {
      locks -= 1;
      if (locks === 0) unlock();
    };
  }, []);
}
