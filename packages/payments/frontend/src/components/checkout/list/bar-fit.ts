import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";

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
 *
 * What comes into view is the field WITH what the buyer reads next under it
 * ({@link focusReach}): a landline's "O celular precisa de DDD e 9 dígitos."
 * grows the bar past the share at 320x568, and a bare input brought to the
 * bottom edge left that message, "Salvar meus dados" and the held button below
 * the fold (FUT-7561 R1 U1-1).
 */
export function revealFocusIn(bar: HTMLElement): void {
  const active = bar.ownerDocument.activeElement;
  if (!(active instanceof HTMLElement) || active === bar.ownerDocument.body || !bar.contains(active)) return;
  const previous = active.style.scrollMarginBottom;
  const reach = focusReach(active, bar);
  if (reach > 0) active.style.scrollMarginBottom = `${reach}px`;
  active.scrollIntoView({ block: "nearest" });
  active.style.scrollMarginBottom = previous;
}

/**
 * How far below the focused element the reveal reaches, in px: down to the
 * bar's bottom — its message, "Salvar meus dados", the button and why it is
 * held — when the field and all that fit on the visible screen together; else
 * down to the bottom of the field's own <label> (the CPF's and the Celular's
 * wrap their complaint), so the message under the field is never left out.
 */
function focusReach(active: HTMLElement, bar: HTMLElement): number {
  const height = visibleHeight(active);
  const focus = active.getBoundingClientRect();
  const barBox = bar.getBoundingClientRect();
  if (height > 0 && barBox.bottom - focus.top <= height) return Math.max(0, barBox.bottom - focus.bottom);
  const label = active.closest("label");
  const own = label && bar.contains(label) ? label.getBoundingClientRect().bottom - focus.bottom : 0;
  return Math.max(0, height > 0 ? Math.min(own, height - focus.height) : own);
}

/** The visible screen's height — `visualViewport`, which shrinks as a phone's keyboard opens — or 0 when unknown. */
function visibleHeight(element: HTMLElement): number {
  const view = element.ownerDocument.defaultView;
  return view?.visualViewport?.height ?? view?.innerHeight ?? 0;
}

/** The field that holds the focus in the bar, and how tall its own <label> was when it took it. */
type FocusHold = { focused: HTMLElement; label: HTMLElement | null; labelHeight: number };

/** The <label> in `bar` that wraps `element` — the CPF's and the Celular's wrap their complaint — else null. */
function ownLabel(element: HTMLElement, bar: HTMLElement): HTMLElement | null {
  const label = element.closest("label");
  return label && bar.contains(label) ? label : null;
}

/** Remember `focused` and its own <label>'s height, as the focus arrives on it. */
function holdFor(focused: HTMLElement, bar: HTMLElement): FocusHold {
  const label = ownLabel(focused, bar);
  return { focused, label, labelHeight: label ? label.getBoundingClientRect().height : 0 };
}

/**
 * How much of the bar's height is its focused field's own message, drawn or
 * dropped since the field took the focus (FUT-7528 R2 U3): the growth (or the
 * shrink) of that field's <label>, 0 once the focus is elsewhere.
 */
function heldGrowth(hold: FocusHold | null): number {
  if (!hold?.label || hold.focused.ownerDocument.activeElement !== hold.focused) return 0;
  return hold.label.getBoundingClientRect().height - hold.labelHeight;
}

/**
 * Whether a bar `barHeight` tall sticks now: the share rule on its height less
 * its focused field's own message ({@link heldGrowth}), and never a bar taller
 * than the whole visible screen, whatever was left out.
 */
function sticksNow(barHeight: number, viewportHeight: number, wasStuck: boolean, hold: FocusHold | null): boolean {
  if (viewportHeight > 0 && barHeight > viewportHeight) return false;
  return barMayStick(barHeight - heldGrowth(hold), viewportHeight, wasStuck);
}

/** Whether `target` (a focus event's target or related target) is in `bar`. */
function inBar(bar: HTMLElement, target: EventTarget | null): target is HTMLElement {
  return target instanceof HTMLElement && bar.contains(target);
}

/** The field already holding the focus in `bar` when it is first measured (a re-measure on a new screen), else null. */
function heldOnMount(bar: HTMLElement): FocusHold | null {
  const active = bar.ownerDocument.activeElement;
  return inBar(bar, active) ? holdFor(active, bar) : null;
}

/**
 * A refusal notice taller than the room above the pinned bar asks the bar to
 * let go (FUT-7610): the CPF block in the bar (FUT-7528) makes it ~390 px at 320x568,
 * and a notice under it could not be read at any scroll. While `letGo` is
 * true the bar scrolls with the page, through the same decision as a bar past
 * `BAR_MAX_SHARE` ({@link useBarStuck}); the buyer's next act (a choice, a
 * keystroke) pins it again ({@link useBarLetGo}). Absent (a host's own card
 * entry, no list): nothing lets go.
 */
interface BarLetGo {
  letGo: boolean;
  release: () => void;
}
export const BarLetGoContext = createContext<BarLetGo | null>(null);

/** Whether the list's refusal has let the bar go (false with no list around it). */
export function useBarLetGoNow(): boolean {
  return useContext(BarLetGoContext)?.letGo ?? false;
}

/**
 * The list's {@link BarLetGo}, and `onAct` to pin the bar again on the buyer's
 * next act (undefined while the bar is pinned). Once the buyer has acted, the
 * same refusal (the list's failure, else the wallet's) drawn again under the
 * row they chose does not let the bar go again; a new one does.
 */
export function useBarLetGo(failure: unknown, walletFailure: unknown): BarLetGo & { onAct: (() => void) | undefined } {
  const refusal = failure ?? walletFailure;
  const [bar, setBar] = useState({ letGo: false, acted: false, refusal });
  // A new refusal may let the bar go again; a refusal gone (a fresh wallet press, a new choice) pins
  // it back, as nothing is left to read (state adjusted while rendering, React's documented pattern).
  if (bar.refusal !== refusal) setBar({ letGo: refusal == null ? false : bar.letGo, acted: false, refusal });
  const release = useCallback(() => setBar((now) => (now.acted ? now : { ...now, letGo: true })), []);
  const repin = useCallback(() => setBar((now) => ({ ...now, letGo: false, acted: true })), []);
  const { letGo } = bar;
  return useMemo(() => ({ letGo, release, onAct: letGo ? repin : undefined }), [letGo, release, repin]);
}

/**
 * The let-go's bookkeeping, once per decision: while `letGo` holds, whether the
 * bar was pinned when it began is kept; once it ends, that is handed back (and
 * forgotten) for the first measure to start from, null when no let-go ended.
 */
function resumedFrom(beforeLetGo: { current: boolean | null }, stuckNow: boolean, letGo: boolean): boolean | null {
  if (letGo) {
    beforeLetGo.current ??= stuckNow;
    return null;
  }
  const before = beforeLetGo.current;
  beforeLetGo.current = null;
  return before;
}

/**
 * Whether the phone's bar sticks: measured on the bar (the host's element when
 * it carries the bar's test id, else the content) against the visible screen —
 * `visualViewport`, which shrinks as a phone's keyboard opens — again on every
 * change of either. `enabled` false (the computer's column) answers true.
 *
 * A field in the bar that gains or loses its message while it has the focus
 * ("O celular precisa de DDD e 9 dígitos." as the Celular is typed) never moves
 * the bar (FUT-7528 R2 U3): the growth of that field's own <label> since it took
 * the focus is left out of the measure, so the bar keeps the place it had and
 * the field does not jump under the thumb. Anything else that changes the bar
 * (a block opening in it) or the screen still counts, a bar taller than the
 * whole screen still scrolls with the page, and the bar is decided again, with
 * nothing left out, as soon as the focus moves to another element or leaves it.
 * `letGo` (a refusal that does not fit above it, {@link BarLetGo}) lets it go
 * too; once false again the bar is decided as it stood before the let-go (a
 * pinned bar under `BAR_MAX_SHARE`), never as one the share had let go.
 */
export function useBarStuck(content: RefObject<HTMLElement | null>, testId: string, enabled: boolean, letGo = false): boolean {
  const [stuck, setStuck] = useState(true);
  const stuckNow = useRef(true);
  const settled = useRef(false);
  // Whether the bar was pinned when a refusal let it go: the first measure after the let-go ends starts from it.
  const beforeLetGo = useRef<boolean | null>(null);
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
      // The column's bar is pinned: a let-go that ends here leaves nothing for the phone's next measure.
      beforeLetGo.current = null;
      setStuck(true);
      return undefined;
    }
    // The host's own element when it carries the bar's test id: its padding counts.
    const bar = element.closest<HTMLElement>(`[data-testid="${testId}"]`) ?? element;
    let lastHeight: number | null = null;
    let hold: FocusHold | null = heldOnMount(bar);
    let resumed = resumedFrom(beforeLetGo, stuckNow.current, letGo);
    const measure = (): void => {
      const height = view.visualViewport?.height ?? view.innerHeight;
      const barHeight = bar.getBoundingClientRect().height;
      const wasStuck = resumed ?? stuckNow.current;
      resumed = null;
      const next = !letGo && sticksNow(barHeight, height, wasStuck, hold);
      const grewOrShrank = lastHeight !== null && barHeight !== lastHeight;
      lastHeight = barHeight;
      if (next !== stuckNow.current) {
        stuckNow.current = next;
        setStuck(next); // the effect above reveals the focus once the flip is drawn
      } else if (grewOrShrank) {
        revealFocusIn(bar);
      }
    };
    // The focus arriving from outside the bar: nothing has grown yet, so the decision stands. Moving
    // within the bar or leaving it: decided again, with the last field's message counted.
    const focusIn = (event: FocusEvent): void => {
      hold = inBar(bar, event.target) ? holdFor(event.target, bar) : null;
      if (inBar(bar, event.relatedTarget)) measure();
    };
    const focusOut = (event: FocusEvent): void => {
      if (inBar(bar, event.relatedTarget)) return;
      hold = null;
      measure();
    };
    measure();
    const observer = typeof view.ResizeObserver === "function" ? new view.ResizeObserver(measure) : null;
    observer?.observe(bar);
    bar.addEventListener("focusin", focusIn);
    bar.addEventListener("focusout", focusOut);
    view.addEventListener("resize", measure);
    view.visualViewport?.addEventListener("resize", measure);
    return () => {
      bar.removeEventListener("focusin", focusIn);
      bar.removeEventListener("focusout", focusOut);
      observer?.disconnect();
      view.removeEventListener("resize", measure);
      view.visualViewport?.removeEventListener("resize", measure);
    };
  }, [content, testId, enabled, letGo]);
  return stuck;
}
