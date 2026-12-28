import { focusTarget } from './focus-by-test-id.core';

/** `id` inside a quoted attribute selector; without `CSS.escape` (an old browser, jsdom) the two characters that end or bend the string. */
const quoted = (id: string): string =>
  typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(id) : id.replace(/["\\]/gu, '\\$&');

/**
 * Moves the keyboard focus to the first element drawn with this `data-testid`,
 * and says whether one is drawn: `false`, with nothing moved, when none is, and
 * on the server. A drawn control that takes no focus (disabled) answers `true`:
 * it is the browser that leaves the focus where it was.
 *
 * It looks once and never waits: a caller whose target is drawn later calls it
 * from the effect or the timer that knows when. Never repeat it until it is
 * `true`: on a device the native half always answers `false`.
 *
 * An element that is no control (a card) takes the focus from code only, out of
 * the Tab order; an editor or a scroller keeps the Tab stop it has. The browser
 * decides whether the ring shows, as for any `focus()`: it does after a key, not
 * after a press.
 */
export function focusByTestId(id: string): boolean {
  if (typeof document === 'undefined') return false;
  const target = document.querySelector<HTMLElement>(`[data-testid="${quoted(id)}"]`);
  if (target === null) return false;
  focusTarget(target);
  return true;
}
