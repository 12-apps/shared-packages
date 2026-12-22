"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

export { splitToFit, type FitRequest, type FitResult } from "./overflow.base";

/**
 * MEASURE A ROW, THEN DECIDE WHAT FITS — the two pieces every "…and the rest
 * goes in the menu" cluster needs, and the only two that are not specific to
 * what is being collapsed.
 *
 * It was extracted from `DataViews`' filter toolbar (`data-views-overflow`),
 * which still owns everything filter-shaped about that bar: what a pill costs,
 * that an APPLIED filter ranks ahead of an idle one, and the ladder that
 * strips the search and the counter. None of that generalises. What does is
 * the pair below — observe a container's width, and greedily keep what fits —
 * and a second copy of a resize-measurement loop is exactly the kind of thing
 * that drifts silently from the first.
 *
 * Both are presentation only: nothing here removes an action, changes a
 * handler, or decides that something should not be reachable. What does not
 * fit is meant to be rendered SOMEWHERE ELSE by the caller — a menu, a panel —
 * never dropped.
 */

/**
 * Observe an element's content width. `0` until the first measurement lands.
 *
 * Zero is a meaningful answer, not a missing one: an SSR pass and a jsdom test
 * both have no `ResizeObserver`, and the callers here read `0` as "degrade
 * nothing" — keep every control inline. That is the honest fallback, because
 * the alternative hides controls behind a trigger that the same environment
 * cannot show either.
 *
 * Code shared with native: there `width` also includes the measured element's
 * horizontal padding (`onLayout` does not tell it apart), so give the measured
 * element none and pad its parent.
 */
export function useMeasuredWidth<T extends HTMLElement = HTMLDivElement>(): {
  ref: RefObject<T | null>;
  width: number;
  /**
   * Native's resize signal; `undefined` here, where the observer below does the
   * work. Code shared with native spreads `measureProps` instead: React warns
   * about an `onLayout={undefined}` handed to a DOM element.
   */
  onLayout: undefined;
  /** Spread on the measured element: `{ ref }` here, `{ ref, onLayout }` on native. */
  measureProps: { ref: RefObject<T | null> };
} {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) setWidth(entry.contentRect.width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, width, onLayout: undefined, measureProps: { ref } };
}
