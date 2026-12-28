import { useCallback, useLayoutEffect, useState, useSyncExternalStore, type KeyboardEvent } from 'react';

/**
 * What only a browser has, behind one name each: the screen's files import
 * `./platform`, and Metro resolves `platform.native.ts` beside it. A service,
 * never a drawing: no component lives here.
 */

/**
 * The element behind a ref of the screen. A ref carries ui's own type, which a
 * React Native app's type check reads as a `View` even in this file, so every
 * service takes it untyped and names the browser's type here, once.
 */
function elementOf(node: unknown): HTMLElement | null {
  return (node ?? null) as HTMLElement | null;
}

/** The detail pane stays in view beside the list while the page scrolls. */
export const PINS_DETAIL = true;

/** Words share the row with the button or chip beside them and wrap there, between words. */
export const WORDS_BASIS = 0;

/** The tabs stay on one row and a long label wraps inside its tab, between words. */
export const WRAPS_TABS = false;

/** The browser clipboard; a page without one (plain http) rejects, and the screen says it could not copy. */
export function clipboardWrite(text: string): Promise<void> {
  if (typeof navigator === 'undefined' || !navigator.clipboard) return Promise.reject(new Error('no clipboard'));
  return navigator.clipboard.writeText(text);
}

/** An element's drawn height, followed as it changes, and the ref that says which element. */
export function useHeight(): [number, (node: unknown) => void] {
  const [height, setHeight] = useState(0);
  const [node, setNode] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!node) return undefined;
    const measure = (): void => setHeight(node.offsetHeight);
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);
  const ref = useCallback((next: unknown): void => setNode(elementOf(next)), []);
  return [height, ref];
}

/** An element's height right now, 0 when there is none. */
export function heightOf(node: unknown): number {
  return elementOf(node)?.getBoundingClientRect().height ?? 0;
}

/** Focus that also brings the element into view. */
export function focusInView(node: unknown): void {
  elementOf(node)?.focus();
}

/** Focus that leaves the scroll where it is. */
export function focusInPlace(node: unknown): void {
  elementOf(node)?.focus({ preventScroll: true });
}

function onResize(changed: () => void): () => void {
  window.addEventListener('resize', changed);
  return () => window.removeEventListener('resize', changed);
}

/** At most this share (0 to 1) of the window's height, in px, following a resize. */
export function useWindowShare(share: number): number | undefined {
  const height = useSyncExternalStore<number | undefined>(
    onResize,
    () => window.innerHeight,
    () => undefined,
  );
  return height === undefined ? undefined : height * share;
}

/** The tab pattern's arrow keys: Left and Right move to the other tab and focus it. */
export function useTabKeys<T extends string>(
  tabs: readonly T[],
  tab: T,
  onTab: (tab: T) => void,
): { onKeyDown: (event: KeyboardEvent<HTMLElement>) => void } {
  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>): void => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const next = tabs[(tabs.indexOf(tab) + 1) % tabs.length] ?? tab;
      onTab(next);
      const list = event.currentTarget;
      requestAnimationFrame(() => list.querySelector<HTMLElement>(`[data-tab="${next}"]`)?.focus());
    },
    [tabs, tab, onTab],
  );
  return { onKeyDown };
}
