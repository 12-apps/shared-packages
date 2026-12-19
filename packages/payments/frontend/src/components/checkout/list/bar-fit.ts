import { useLayoutEffect, useState, type RefObject } from "react";

/**
 * The share of the visible screen the bar may cover and still stick to its
 * bottom (FUT-7560 R1 U1). Since the CPF moved into the bar (FUT-7528) the bar
 * holds a whole block; with a phone's keyboard open (320x380) it grew taller
 * than the screen, and a stuck bar that tall covers every card field at every
 * scroll position. Past this share it stops sticking and scrolls with the page,
 * so the fields above it can be reached. 0.8 keeps it stuck at 320x568 (78%)
 * and at 390x844, and lets it go at 390x420 (89%) and 320x380 (117%).
 */
export const BAR_MAX_SHARE = 0.8;

/** Whether a bar `barHeight` tall may stick over a screen `viewportHeight` tall. */
export function barMayStick(barHeight: number, viewportHeight: number): boolean {
  if (!(viewportHeight > 0)) return true;
  return barHeight <= viewportHeight * BAR_MAX_SHARE;
}

/**
 * Whether the phone's bar sticks: measured on the bar (the host's element when
 * it carries the bar's test id, else the content) against the visible screen —
 * `visualViewport`, which shrinks as a phone's keyboard opens — again on every
 * change of either. `enabled` false (the computer's column) answers true.
 */
export function useBarStuck(content: RefObject<HTMLElement | null>, testId: string, enabled: boolean): boolean {
  const [stuck, setStuck] = useState(true);
  useLayoutEffect(() => {
    const element = content.current;
    const view = element?.ownerDocument.defaultView;
    if (!enabled || !element || !view) {
      setStuck(true);
      return undefined;
    }
    // The host's own element when it carries the bar's test id: its padding counts.
    const bar = element.closest<HTMLElement>(`[data-testid="${testId}"]`) ?? element;
    const measure = (): void => {
      const height = view.visualViewport?.height ?? view.innerHeight;
      setStuck(barMayStick(bar.getBoundingClientRect().height, height));
    };
    measure();
    const observer = typeof view.ResizeObserver === "function" ? new view.ResizeObserver(measure) : null;
    observer?.observe(bar);
    view.addEventListener("resize", measure);
    view.visualViewport?.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      view.removeEventListener("resize", measure);
      view.visualViewport?.removeEventListener("resize", measure);
    };
  }, [content, testId, enabled]);
  return stuck;
}
