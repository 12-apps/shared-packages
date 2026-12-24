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

/** What Tab can stop on, as the web's `Dialog.focus` lists it. */
const FOCUSABLE = [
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

/** The controls in `box` that Tab stops on, in the page's order: none taken out of the order, none off. */
export function tabStopsIn(box: PageElement): PageElement[] {
  return [...box.querySelectorAll(FOCUSABLE)].filter((control) => control.tabIndex >= 0 && !control.matches(':disabled'));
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
