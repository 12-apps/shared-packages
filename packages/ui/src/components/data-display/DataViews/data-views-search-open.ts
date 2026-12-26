import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

/**
 * WHETHER THE KEYWORD BOX IS OPEN, owned by the overflow hook rather than the
 * bar: the ladder prices an open box as a box, so it has to know. Kept in the
 * bar, the box opened from the magnifier was still priced as the 40 px icon,
 * and the pills it should have shed were drawn under the toolbar's controls
 * (FUT-9118).
 *
 * A FOCUSED box counts as open too. A keyword committed under the caret prices
 * its "Limpar", which can tip the bar onto the collapsed rung: drawn as the
 * magnifier there, the resting box was unmounted mid-word, its focus lost and
 * the next key dropped (FUT-9118). Counted as open, it stays a box, priced as
 * one, until it loses the focus.
 */
export interface SearchOpenState {
  /** The box was opened from the magnifier; it stays open until its ✕ or Escape. */
  searchOpen?: boolean;
  /** Opens or closes it. Absent on a split built by hand, where the bar keeps its own. */
  onSearchOpenChange?: (open: boolean) => void;
  /** The box holds the focus: open to the ladder until it loses it. */
  searchFocused?: boolean;
  /** Called as the box gains and loses the focus. */
  onSearchFocusChange?: (focused: boolean) => void;
}

/** What the bar reads of the open state. */
export interface SearchOpen {
  /** Opened from the magnifier: the box takes the focus as it is drawn. */
  opened: boolean;
  /** Opened or focused: never drawn as the magnifier, whatever the rung. */
  open: boolean;
  setOpened: (open: boolean) => void;
  setFocused: (focused: boolean) => void;
}

/** Open, to the ladder: opened from the magnifier, or holding the focus. */
export function isSearchOpen(state: SearchOpenState): boolean {
  return state.searchOpen === true || state.searchFocused === true;
}

/** The open state a split carries, or the bar's own when the split does not carry one. */
export function useSearchOpen(owner: SearchOpenState): SearchOpen {
  const [local, setLocal] = useState<SearchOpenState>({});
  const own = owner.onSearchOpenChange === undefined;
  const state = own ? local : owner;
  return {
    opened: state.searchOpen === true,
    open: isSearchOpen(state),
    setOpened: own ? (searchOpen) => setLocal((was) => ({ ...was, searchOpen })) : owner.onSearchOpenChange ?? noop,
    setFocused: own
      ? (searchFocused) => setLocal((was) => ({ ...was, searchFocused }))
      : owner.onSearchFocusChange ?? noop,
  };
}

function noop(): void {}

/**
 * The box's focus handlers, which also report the focus LOST when the field
 * goes without a blur: drawn as the magnifier or unmounted while focused, a
 * field never fires one, and the bar would have kept an absent box open.
 *
 * A blur that hands the focus to one of the box's own controls (`inside`, its
 * clear ✕) is not a loss. Where only the focus holds the box open, pressing the
 * ✕ moved the focus onto it, the box became the magnifier before the press
 * landed, and the keyword was never cleared (FUT-9118). The next focus is read
 * off the event: react-native-web hands on the DOM one, whose `relatedTarget`
 * says where the focus went; a blur on a phone carries none, and a tap there
 * does not take the focus off the field.
 */
export function useFocusReport(
  onFocusChange: ((focused: boolean) => void) | undefined,
  /** The field is drawn (not the magnifier). */
  drawn: boolean,
  /** The box's own focusable parts: a blur onto one of them keeps the box open. */
  inside: ReadonlyArray<RefObject<unknown>> = [],
): { onFocus: () => void; onBlur: (event?: unknown) => void } {
  const focused = useRef(false);
  const report = useRef(onFocusChange);
  useEffect(() => {
    report.current = onFocusChange;
  });
  const lose = useCallback((): void => {
    if (!focused.current) return;
    focused.current = false;
    report.current?.(false);
  }, []);
  useEffect(() => {
    if (!drawn) lose();
  }, [drawn, lose]);
  useEffect(() => lose, [lose]);
  return {
    onFocus: () => {
      focused.current = true;
      report.current?.(true);
    },
    onBlur: (event) => {
      const next = nextFocus(event);
      if (next !== null && inside.some((part) => part.current === next)) return;
      lose();
    },
  };
}

/** Where a blur sends the focus, or null when the event does not say. */
function nextFocus(event: unknown): unknown {
  if (typeof event !== "object" || event === null) return null;
  const blur = event as { relatedTarget?: unknown; nativeEvent?: { relatedTarget?: unknown } };
  return blur.relatedTarget ?? blur.nativeEvent?.relatedTarget ?? null;
}
