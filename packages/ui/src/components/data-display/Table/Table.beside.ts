/** On a held cell, which a control under the fixed column is told from. */
export const FIXED_CELL = 'data-table-fixed';

// The DOM as far as it is used here: a device's build has no types for it.
interface Placed {
  getBoundingClientRect: () => { left: number; right: number };
}
interface Focused extends Placed {
  closest: (selector: string) => unknown;
}
/** `key` is a key press's only, and a press that a browser's autofill makes up has none. */
interface Happening {
  key?: string;
  target: unknown;
}
type Listener = (event: Happening) => void;
interface Heard {
  addEventListener: (type: string, listener: Listener, capture?: boolean) => void;
  removeEventListener: (type: string, listener: Listener, capture?: boolean) => void;
}
interface BrowserWindow extends Heard {
  getComputedStyle: (element: never) => { direction: string };
}
export interface BrowserScroller extends Placed, Heard {
  scrollLeft: number;
  ownerDocument: { defaultView: unknown };
}

const windowOf = ({ ownerDocument }: BrowserScroller): BrowserWindow => ownerDocument.defaultView as BrowserWindow;

export const isRightToLeft = (scroller: BrowserScroller): boolean =>
  windowOf(scroller).getComputedStyle(scroller as never).direction === 'rtl';

/** Held down, these move no focus; a click may be made with one. */
const MODIFIERS = ['Shift', 'Control', 'Alt', 'Meta'];

/**
 * Moves `scroller` so a control that takes the focus while a key is down
 * stands beside the held column, never partly under it. The browser does so by
 * itself, by the scroller's `scroll-padding`, only for a control wholly out of
 * sight. A pointer's focus moves nothing, or its click would miss; nor does
 * the one a window gives back, or the reader would lose the place. `held` is
 * the column's width at the side the lines start from. Returns what stops it.
 */
export const keepBeside = (scroller: BrowserScroller, held: (rtl: boolean) => number): (() => void) => {
  const view = windowOf(scroller);
  let byKey = false;
  const press = ({ key }: Happening): void => {
    if (key && !MODIFIERS.includes(key)) byKey = true;
  };
  const release = (): void => {
    byKey = false;
  };
  const bring = (event: Happening): void => {
    const target = event.target as Focused;
    if (!byKey || target.closest(`[${FIXED_CELL}]`)) return;
    const rtl = isRightToLeft(scroller);
    const width = held(rtl);
    const shown = scroller.getBoundingClientRect();
    const control = target.getBoundingClientRect();
    const under = rtl ? control.right - (shown.right - width) : shown.left + width - control.left;
    if (width > 0 && under > 0) scroller.scrollLeft += rtl ? under : -under;
  };
  view.addEventListener('keydown', press, true);
  view.addEventListener('keyup', release, true);
  view.addEventListener('pointerdown', release, true);
  // The window's own: caught on the way down, it would be each control's that the key leaves.
  view.addEventListener('blur', release);
  scroller.addEventListener('focusin', bring);
  return () => {
    view.removeEventListener('keydown', press, true);
    view.removeEventListener('keyup', release, true);
    view.removeEventListener('pointerdown', release, true);
    view.removeEventListener('blur', release);
    scroller.removeEventListener('focusin', bring);
  };
};
