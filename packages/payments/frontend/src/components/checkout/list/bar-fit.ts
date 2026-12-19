import { useLayoutEffect, useRef, useState, type RefObject } from "react";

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

/**
 * The share a bar that already scrolls with the page must come back under to
 * stick again (FUT-7560 R2). Without the gap a bar near the line flaps: a hint
 * line drawn or dropped while the CPF is typed, or the host's bar measuring a
 * few pixels apart fixed and in the flow, would pin it and let it go in turn.
 */
export const BAR_RESTICK_SHARE = 0.72;

/**
 * Whether a bar `barHeight` tall may stick over a screen `viewportHeight` tall;
 * `wasStuck` false (it scrolls with the page now) asks it to come back under
 * `BAR_RESTICK_SHARE` first.
 */
export function barMayStick(barHeight: number, viewportHeight: number, wasStuck = true): boolean {
  if (!(viewportHeight > 0)) return true;
  return barHeight <= viewportHeight * (wasStuck ? BAR_MAX_SHARE : BAR_RESTICK_SHARE);
}

/**
 * Bring the focus back into view when it sits in the bar and the bar has just
 * moved under it (FUT-7560 R2 U2-1, U2-2). A focus move into the bar (the CPF
 * after Pix, Pagar after the CVV) scrolls while the bar still sticks, where the
 * field is already on screen; a frame later the bar grows past the share and
 * drops into the page flow, or changes height, and the focused field lands
 * below the fold. Asked again once the bar has settled, `nearest` scrolls it
 * back, and does nothing when it is already in view. The row reveal
 * (`reveal-row.ts`) asks it too after each scroll of its own (FUT-7560 R3
 * U3-1), so a focus in the bar is always what the last scroll leaves in view.
 */
export function revealFocusIn(bar: HTMLElement): void {
  const active = bar.ownerDocument.activeElement;
  if (active instanceof HTMLElement && active !== bar.ownerDocument.body && bar.contains(active)) {
    active.scrollIntoView({ block: "nearest" });
  }
}

/**
 * Whether the phone's bar sticks: measured on the bar (the host's element when
 * it carries the bar's test id, else the content) against the visible screen —
 * `visualViewport`, which shrinks as a phone's keyboard opens — again on every
 * change of either. `enabled` false (the computer's column) answers true.
 */
export function useBarStuck(content: RefObject<HTMLElement | null>, testId: string, enabled: boolean): boolean {
  const [stuck, setStuck] = useState(true);
  const stuckNow = useRef(true);
  const settled = useRef(false);
  // After a flip has been drawn (sticky <-> in the flow): the focus in the bar back into view.
  useLayoutEffect(() => {
    stuckNow.current = stuck;
    const element = content.current;
    if (!settled.current || !element) {
      settled.current = true;
      return;
    }
    revealFocusIn(element.closest<HTMLElement>(`[data-testid="${testId}"]`) ?? element);
  }, [stuck, content, testId]);
  useLayoutEffect(() => {
    const element = content.current;
    const view = element?.ownerDocument.defaultView;
    if (!enabled || !element || !view) {
      stuckNow.current = true;
      setStuck(true);
      return undefined;
    }
    // The host's own element when it carries the bar's test id: its padding counts.
    const bar = element.closest<HTMLElement>(`[data-testid="${testId}"]`) ?? element;
    let lastHeight: number | null = null;
    const measure = (): void => {
      const height = view.visualViewport?.height ?? view.innerHeight;
      const barHeight = bar.getBoundingClientRect().height;
      const next = barMayStick(barHeight, height, stuckNow.current);
      const grewOrShrank = lastHeight !== null && barHeight !== lastHeight;
      lastHeight = barHeight;
      if (next !== stuckNow.current) {
        stuckNow.current = next;
        setStuck(next); // the effect above reveals the focus once the flip is drawn
      } else if (grewOrShrank) {
        revealFocusIn(bar);
      }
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
