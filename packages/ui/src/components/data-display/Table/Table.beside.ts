/** On a held cell, which a control under the fixed column is told from. */
export const FIXED_CELL = 'data-table-fixed';

// The DOM as far as it is used here: a device's build has no types for it.
interface Placed {
  getBoundingClientRect: () => { left: number };
}
interface Focused extends Placed {
  matches: (selector: string) => boolean;
  closest: (selector: string) => unknown;
}
type FocusListener = (event: { target: unknown }) => void;
export interface BrowserScroller extends Placed {
  scrollLeft: number;
  addEventListener: (type: 'focusin', listener: FocusListener) => void;
  removeEventListener: (type: 'focusin', listener: FocusListener) => void;
}

/**
 * Moves `scroller` so a control the keyboard focused stands beside the column
 * `held` wide, never partly under it. The browser does so by itself, by the
 * scroller's `scroll-padding`, only for a control wholly out of sight. A
 * pointer's focus moves nothing, or its click would miss. Returns what stops it.
 */
export const keepBeside = (scroller: BrowserScroller, held: () => number): (() => void) => {
  const bring: FocusListener = (event) => {
    const target = event.target as Focused;
    if (!target.matches(':focus-visible') || target.closest(`[${FIXED_CELL}]`)) return;
    const under = scroller.getBoundingClientRect().left + held() - target.getBoundingClientRect().left;
    if (under > 0) scroller.scrollLeft -= under;
  };
  scroller.addEventListener('focusin', bring);
  return () => scroller.removeEventListener('focusin', bring);
};
