import type { View } from 'react-native';

export interface LaidOutSize {
  width: number;
  height: number;
}

const near = (a: number, b: number): boolean => Math.abs(a - b) < 1;

/**
 * The size of a mounted view, read AT ONCE: in a layout effect it is the size
 * the commit just made, before anyone sees it, so a state set from it there is
 * part of the same frame. `onLayout` says the same only after that frame.
 *
 * `null` where nothing is laid out (a test, a server, a hidden tab): `onLayout`
 * is still the one to wait for.
 */
export function laidOutSize(node: View | null): LaidOutSize | null {
  if (!node?.offsetWidth) return null;
  const { offsetWidth: width, offsetHeight: height } = node;
  // The offsets are whole px; the rect has the fractions, and any transform round the view with them.
  const exact = node.getBoundingClientRect();
  return near(exact.width, width) && near(exact.height, height) ? { width: exact.width, height: exact.height } : { width, height };
}

/** The one browser class used here, typed by hand: this code is checked with no DOM. */
type SizeObserver = new (listener: () => void) => { observe: (node: View) => void; disconnect: () => void };

/**
 * Calls `listener` whenever the view's size changes, being shown again after
 * being hidden included, BEFORE that size is seen. Only a browser can: a device
 * has no such observer and says it through `onLayout`. Returns how to stop.
 */
export function watchSize(node: View | null, listener: () => void): () => void {
  const { ResizeObserver: Observer } = globalThis as unknown as { ResizeObserver?: SizeObserver };
  if (!node || !Observer) return () => {};
  const observer = new Observer(listener);
  observer.observe(node);
  return () => observer.disconnect();
}
