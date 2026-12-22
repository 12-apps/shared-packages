import * as React from 'react';
import { Platform } from 'react-native';

/** The part of a browser this file uses; React Native's own types have none of it. */
interface Element {
  style: {
    getPropertyValue: (name: string) => string;
    getPropertyPriority: (name: string) => string;
    setProperty: (name: string, value: string, priority: string) => void;
    removeProperty: (name: string) => void;
  };
  clientWidth: number;
}
interface Viewport {
  width: number;
  scale: number;
}
interface Browser {
  document: { body: Element; documentElement: Element };
  innerWidth: number;
  visualViewport?: Viewport;
  /** `scrollbarGutter` is missing where the browser does not know it. */
  getComputedStyle: (element: Element) => { overflowX: string; overflowY: string; scrollbarGutter?: string };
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
 * what is fixed over it, a dialog say, moves or widens. Answers how to undo it.
 */
function lockWindow({ document, innerWidth, visualViewport, getComputedStyle }: Browser): () => void {
  const { body, documentElement: html } = document;
  const { overflowX, overflowY, scrollbarGutter } = getComputedStyle(html);
  const inCharge = overflowX === 'visible' && overflowY === 'visible' ? body : html;
  const bar = innerWidth - html.clientWidth;
  const undo: (() => void)[] = [];
  if (bar > 0 && scrollbarGutter !== undefined) {
    if (scrollbarGutter === 'auto') undo.push(hold(html, 'stable', ['scrollbar-gutter']));
    if (visualViewport) undo.push(leaveOutGutter(visualViewport, bar));
  }
  undo.push(hold(inCharge, 'hidden', OVERFLOW));
  return () => undo.forEach((step) => step());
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
    if (locks === 0) unlock = lockWindow(globalThis as unknown as Browser);
    locks += 1;
    return () => {
      locks -= 1;
      if (locks === 0) unlock();
    };
  }, []);
}
