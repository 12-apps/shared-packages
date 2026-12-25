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

/** What a browser's Tab can stop on, as the web's `Dialog.focus` lists it. */
const TAB_STOPS = [
  'input:not([type="hidden"])',
  'select',
  'textarea',
  'a[href]',
  'button',
  '[tabindex]',
  'audio[controls]',
  'video[controls]',
  '[contenteditable]:not([contenteditable="false"])',
].join(',');

/**
 * Tab stops on an editor with no tabindex, though Chrome reports its tabIndex
 * as -1 (FUT-9017); a tabindex the page set still decides.
 */
const EDITOR = '[contenteditable]:not([contenteditable="false"]):not([tabindex])';
const isTabStop = (stop: PageElement): boolean => stop.tabIndex >= 0 || stop.matches(EDITOR);

/**
 * The controls in `box` that Tab stops on, in page order: one list for every
 * native focus walker. `tabIndex` leaves out what is only focused by code.
 */
export function tabStops(box: PageElement): PageElement[] {
  return [...box.querySelectorAll(TAB_STOPS)].filter((stop) => isTabStop(stop) && !stop.matches(':disabled'));
}

/** Focuses the last thing in `box` Tab stops on, and tells whether one took it: a disabled or hidden one does not. */
export function focusLastTabStop(box: PageElement): boolean {
  for (const stop of tabStops(box).reverse()) {
    focusControl(stop);
    if (box.ownerDocument.activeElement === stop) return true;
  }
  return false;
}
