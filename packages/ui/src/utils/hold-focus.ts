import { focusTarget, type FocusTarget } from './focus-by-test-id.core';

/** What both halves read of an element of the page, typed by hand: native code is checked with no DOM. */
interface Drawn extends FocusTarget {
  isConnected: boolean;
  getAttribute: (name: string) => string | null;
}

/** The page: a browser's, or the one react-native-web draws on. A server and a device have none. */
interface Page {
  body: unknown;
  activeElement: Drawn | null;
  querySelector: (selector: string) => Drawn | null;
  addEventListener: (type: string, listener: () => void, capture: true) => void;
  removeEventListener: (type: string, listener: () => void, capture: true) => void;
}

const currentPage = (): Page | undefined => (globalThis as { document?: Page }).document;

/** A closing popup gives the focus back to its opener a moment after it closes: the tries outlast it. */
const FIRST_TRY_MS = 50;
const NEXT_TRY_MS = 100;
const TRIES = 15;

/** What counts as the person acting. */
const ACTS = ['keydown', 'pointerdown'] as const;

const find = (page: Page, id: string): Drawn | null =>
  page.querySelector(`[data-testid="${id.replace(/["\\]/gu, '\\$&')}"]`);

/**
 * Holds the keyboard focus on the first of `ids` that is drawn, in the order of
 * the list, for a second and a half: 15 tries, the first after 50 ms. For the
 * moment after a popup closes or a list is read again, when the target is not
 * drawn yet or something else takes the focus back.
 *
 * The person always wins: the first key or press anywhere ends the hold for
 * good. Nothing else does, neither a click from code nor the focus moving. With
 * no ids, on the server and on a device it does nothing. Two holds run side by
 * side, so give one call every id that will do.
 *
 * For a target that is drawn already and keeps the focus, `focusByTestId` is
 * enough.
 */
export function holdFocusByTestId(ids: readonly string[] | undefined): void {
  const page = currentPage();
  if (page === undefined || ids === undefined || ids.length === 0) return;
  let tries = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const end = (): void => {
    clearTimeout(timer);
    ACTS.forEach((act) => page.removeEventListener(act, end, true));
  };
  const attempt = (): void => {
    // A test's page can be torn down between two tries.
    if (currentPage() === undefined) return;
    const target = ids.map((id) => find(page, id)).find((one) => one !== null);
    if (target && page.activeElement !== target) focusTarget(target);
    tries += 1;
    if (tries < TRIES) timer = setTimeout(attempt, NEXT_TRY_MS);
    else end();
  };
  ACTS.forEach((act) => page.addEventListener(act, end, true));
  timer = setTimeout(attempt, FIRST_TRY_MS);
}

/** The control that had the focus when `focusedControl` was asked. */
export interface FocusedControl {
  /** Its test id; `undefined` for a control that has none. */
  testId: string | undefined;
  /** Whether that same element is still on the page. One drawn anew with the same test id is another: `false`. */
  drawn: () => boolean;
}

/**
 * The control that has the keyboard focus now, or `null` when the focus is lost
 * (on the page itself). Ask before an update that may redraw the control, and
 * `drawn()` after it says whether the person still has it. On the server and on
 * a device it is always `null`.
 */
export function focusedControl(): FocusedControl | null {
  const page = currentPage();
  const element = page?.activeElement;
  if (!element || element === page?.body) return null;
  return {
    testId: element.getAttribute('data-testid') ?? undefined,
    drawn: () => element.isConnected,
  };
}
