/** Where focus goes once a reader's own tap has folded or opened the button, in a page. A device's half is `focus-after-fold.native.ts`. */
const FOCUS_OPEN = '[data-testid="attention-dock"] [data-testid="attention-button"]';
const FOCUS_OPEN_EMPTY = '[data-testid="attention-dock"] [data-testid="attention-collapse"]';
const FOCUS_FOLDED = '[data-testid="attention-tab"]';

/** Opened: the button when there is one, the "−" otherwise. Folded: the tab. */
export function focusAfterFold(now: 'open' | 'folded'): void {
  const selector = now === 'folded' ? FOCUS_FOLDED : `${FOCUS_OPEN}, ${FOCUS_OPEN_EMPTY}`;
  const candidates = Array.from(document.querySelectorAll<HTMLElement>(selector));
  (candidates.find((element) => element.dataset.testid === 'attention-button') ?? candidates[0])?.focus();
}
