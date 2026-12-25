/** What the focus code reads of a browser's element, typed by hand: native code is checked with no DOM. */
export interface PageElement {
  ownerDocument: { activeElement: PageElement | null; body: PageElement };
  isConnected: boolean;
  tabIndex: number;
  contains: (other: PageElement | null) => boolean;
  matches: (selector: string) => boolean;
  querySelectorAll: (selector: string) => Iterable<PageElement>;
  hasAttribute: (name: string) => boolean;
  setAttribute: (name: string, value: string) => void;
  focus: (options?: FocusOptions) => void;
  /** Not in jsdom. */
  scrollIntoView?: (options: { block: 'nearest'; inline: 'nearest' }) => void;
}

interface FocusOptions {
  preventScroll?: boolean;
}

/** Whether the focus is on something inside `box`. */
export function holdsFocus(box: PageElement): boolean {
  const { activeElement } = box.ownerDocument;
  return activeElement !== box && box.contains(activeElement);
}

/** Whether nothing on the page has the focus: a browser gives it to the body. */
export function isFocusLost({ ownerDocument: { activeElement, body } }: PageElement): boolean {
  return activeElement === null || activeElement === body;
}

/** Focuses a box that is no control, which Tab still does not stop on. */
export function focusBox(box: PageElement, options?: FocusOptions): void {
  if (!box.hasAttribute('tabindex')) box.setAttribute('tabindex', '-1');
  box.focus(options);
}

/**
 * Focuses a control and leaves the page where it is, unless the browser shows
 * the focus there: a person on the keyboard has to see where it went.
 */
export function focusControl(control: PageElement): void {
  control.focus({ preventScroll: true });
  if (control.matches(':focus-visible')) control.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}

/** What a browser's Tab can stop on; `tabIndex` then leaves out what is only focused by code. */
const TAB_STOPS = 'a[href],button,input,select,textarea,[tabindex]';

/** Focuses the last thing in `box` Tab stops on, and tells whether one took it: a disabled or hidden one does not. */
export function focusLastTabStop(box: PageElement): boolean {
  const stops = [...box.querySelectorAll(TAB_STOPS)].filter((stop) => stop.tabIndex >= 0);
  for (const stop of stops.reverse()) {
    focusControl(stop);
    if (box.ownerDocument.activeElement === stop) return true;
  }
  return false;
}
