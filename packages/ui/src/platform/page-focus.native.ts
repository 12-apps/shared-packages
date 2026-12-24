/** What the focus code reads of a browser's element, typed by hand: native code is checked with no DOM. */
export interface PageElement {
  ownerDocument: { activeElement: PageElement | null };
  tabIndex: number;
  contains: (other: PageElement | null) => boolean;
  matches: (selector: string) => boolean;
  querySelectorAll: (selector: string) => Iterable<PageElement>;
  hasAttribute: (name: string) => boolean;
  setAttribute: (name: string, value: string) => void;
  focus: () => void;
}

/** Whether the focus is on something inside `box`. */
export function holdsFocus(box: PageElement): boolean {
  const { activeElement } = box.ownerDocument;
  return activeElement !== box && box.contains(activeElement);
}

/** Focuses a box that is no control, which Tab still does not stop on. */
export function focusBox(box: PageElement): void {
  if (!box.hasAttribute('tabindex')) box.setAttribute('tabindex', '-1');
  box.focus();
}
