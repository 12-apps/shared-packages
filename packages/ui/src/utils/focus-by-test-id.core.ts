/** What both halves read of a browser's element, typed by hand: native code is checked with no DOM. */
export interface FocusTarget {
  ownerDocument: { activeElement: unknown };
  tabIndex: number;
  hasAttribute: (name: string) => boolean;
  setAttribute: (name: string, value: string) => void;
  removeAttribute: (name: string) => void;
  focus: () => void;
}

/**
 * Focuses `target`, which takes a `tabindex` of -1 only when it needs one. An
 * editor or a scroller takes the focus by itself though Chrome reports its
 * `tabIndex` as -1, and an attribute would end its Tab stop: so the focus is
 * tried first, and an attribute that did not help (the element is hidden) is
 * taken off again.
 */
export function focusTarget(target: FocusTarget): void {
  const hasFocus = (): boolean => target.ownerDocument.activeElement === target;
  target.focus();
  if (hasFocus() || target.tabIndex >= 0 || target.hasAttribute('tabindex')) return;
  target.setAttribute('tabindex', '-1');
  target.focus();
  if (!hasFocus()) target.removeAttribute('tabindex');
}
