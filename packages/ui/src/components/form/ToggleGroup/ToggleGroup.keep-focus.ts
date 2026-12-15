import { useCallback, useEffect, useRef, type ForwardedRef, type RefCallback } from 'react';

import type { ToggleOption } from './ToggleGroup.base';

/**
 * WHERE THE FOCUS GOES WHEN THE PART THE PERSON PICKED TURNS DISABLED (web).
 *
 * A pick the app then refuses (a 409 and a re-read, FUT-6799) can come back
 * with that option disabled. A disabled button cannot hold focus, so the
 * browser drops it to the page: a keyboard or screen-reader user is left with
 * nothing focused. Here the focus moves to the chosen part, else the first live
 * one, else the group itself.
 *
 * Only for the person's own act: the pick is remembered from the group's
 * `change` when its part holds the focus, and forgotten when they move the focus elsewhere themselves, so a
 * state arriving later from elsewhere never moves the focus. A group disabled
 * whole keeps no focus to hand. Native has no keyboard focus to lose
 * (NATIVE-NOTES.md).
 */
export function useKeepFocus(
  forwarded: ForwardedRef<HTMLDivElement>,
  { options, value, dataTestId, disabled }: { options: readonly ToggleOption[]; value: unknown; dataTestId: string; disabled: boolean },
): {
  ref: RefCallback<HTMLDivElement>;
  /** The group's `change`, remembering the pick first; undefined stays undefined. */
  picking: <E, V>(onChange: ((event: E, next: V) => void) | undefined) => ((event: E, next: V) => void) | undefined;
} {
  const group = useRef<HTMLDivElement | null>(null);
  const picked = useRef<string | null>(null);
  const ref = useCallback(
    (node: HTMLDivElement | null) => {
      group.current = node;
      if (typeof forwarded === 'function') forwarded(node);
      else if (forwarded) forwarded.current = node;
    },
    [forwarded],
  );
  useEffect(() => {
    const node = group.current;
    if (!node) return undefined;
    // A blur the person made, not the one a part's own disabling causes.
    const forget = (event: FocusEvent): void => {
      if (!(event.target as HTMLButtonElement | null)?.disabled) picked.current = null;
    };
    node.addEventListener('focusout', forget);
    return () => node.removeEventListener('focusout', forget);
  }, []);
  useEffect(() => {
    const node = group.current;
    const last = picked.current;
    if (!node || last === null || !lostFocus(node, last, options, dataTestId)) return;
    picked.current = null;
    focusNext(node, value, options, disabled, dataTestId);
  }, [options, value, disabled, dataTestId]);
  const picking = <E, V>(onChange: ((event: E, next: V) => void) | undefined) =>
    onChange &&
    ((event: E, next: V) => {
      // Only a pick whose part holds the focus: where a click does not focus the
      // button (Safari, Firefox on macOS, iOS), nothing is in the group to keep,
      // and a later state from elsewhere must not pull the focus in (FUT-6799).
      const node = group.current;
      picked.current = typeof next === 'string' && node !== null && holdsFocus(node, dataTestId, next) ? next : null;
      onChange(event, next);
    });
  return { ref, picking };
}

/** The part by its test id, compared as a string: no selector is built, so any value is safe. */
const partOf = (group: HTMLElement, dataTestId: string, value: string): HTMLButtonElement | null => {
  const id = `${dataTestId}-item-${value}`;
  return [...group.querySelectorAll<HTMLButtonElement>('[data-testid]')].find((part) => part.getAttribute('data-testid') === id) ?? null;
};

const holdsFocus = (group: HTMLElement, dataTestId: string, value: string): boolean => {
  const part = partOf(group, dataTestId, value);
  return part !== null && part === group.ownerDocument.activeElement;
};

/** The picked part was turned off on its own, and the focus is lost: on the page, or still on it. */
function lostFocus(group: HTMLElement, last: string, options: readonly ToggleOption[], dataTestId: string): boolean {
  if (!options.some((option) => option.value === last && option.disabled === true)) return false;
  const active = group.ownerDocument.activeElement;
  return active === null || active === group.ownerDocument.body || active === partOf(group, dataTestId, last);
}

/** The chosen part, else the first live one, else the group (made focusable for it). */
function focusNext(group: HTMLElement, value: unknown, options: readonly ToggleOption[], disabled: boolean, dataTestId: string): void {
  const live = (one: unknown): HTMLButtonElement | null => {
    const part = typeof one === 'string' ? partOf(group, dataTestId, one) : null;
    return part && !part.disabled ? part : null;
  };
  const next = live(value) ?? (disabled ? null : live(options.find((option) => option.disabled !== true)?.value));
  if (next) {
    next.focus();
    return;
  }
  group.tabIndex = -1;
  group.focus();
}
