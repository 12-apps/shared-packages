"use client";

import { useEffect, useRef, type RefObject } from "react";

/**
 * The keyboard's place when a control's menu closes. Closing measures the bar
 * again, and a control its new label sent into "Mais" unmounts in that same
 * commit, with the button its menu would give the focus back to. The focus
 * then falls to the page: put it on "Mais", where the control went (FUT-8412).
 *
 * Only a focus the close LOST is moved. One that is on any element, because the
 * control stayed or because a click put it there, is left alone.
 *
 * `frozen` is the bar's own, at this render: the close waits for the first
 * render that is not, the one that measured the bar again. A render of the open
 * menu can still have its effect to run at the close, and would take it as its
 * own while the control is on the bar. That first render always takes it, so
 * no later one moves the focus for an old close.
 */
export function useFocusAfterClose(inlineIds: string[], frozen: boolean): {
  moreRef: RefObject<HTMLButtonElement | null>;
  /** Call as the control's menu closes. */
  onClosed: (fieldId: string) => void;
} {
  const moreRef = useRef<HTMLButtonElement>(null);
  const closed = useRef<string | null>(null);
  // An effect, not a layout effect: the menu's own focus trap restores in one.
  useEffect(() => {
    if (frozen) return;
    const id = closed.current;
    closed.current = null;
    if (id === null || inlineIds.includes(id)) return;
    const { activeElement, body } = document;
    if (activeElement === null || activeElement === body) moreRef.current?.focus();
  });
  return {
    moreRef,
    onClosed: (fieldId) => {
      closed.current = fieldId;
    },
  };
}
