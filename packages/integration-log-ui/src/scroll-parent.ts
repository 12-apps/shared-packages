/**
 * What scrolls the screen. A host may mount it in a shell whose scrolling
 * element is a container, not the window (FUT-571 review B1: the Super Admin
 * scrolls `main`, so a saved `window.scrollY` was always 0). The screen saves
 * and restores the scroll of its NEAREST scrolling ancestor, and falls back to
 * the window when no ancestor scrolls.
 */
export type ScrollTarget = HTMLElement | Window;

const SCROLLING = /^(auto|scroll|overlay)$/;

function scrolls(element: HTMLElement): boolean {
  const { overflowY } = window.getComputedStyle(element);
  return SCROLLING.test(overflowY) && element.scrollHeight > element.clientHeight;
}

/**
 * The nearest ancestor of `node` that scrolls vertically, or the window. The
 * node comes untyped, as in `./platform`: a ref of the screen carries ui's type.
 */
export function scrollParentOf(node: unknown): ScrollTarget {
  let current = (node as Element | null)?.parentElement ?? null;
  while (current && current !== document.body && current !== document.documentElement) {
    if (scrolls(current)) return current;
    current = current.parentElement;
  }
  return window;
}

export function readScroll(target: ScrollTarget): number {
  return target === window ? window.scrollY : (target as HTMLElement).scrollTop;
}

export function writeScroll(target: ScrollTarget, top: number): void {
  if (target === window) window.scrollTo(0, top);
  else (target as HTMLElement).scrollTop = top;
}
