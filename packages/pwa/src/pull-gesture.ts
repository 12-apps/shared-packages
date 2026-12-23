/**
 * The pull-to-refresh gesture (12-61): its arithmetic, from `pull-tracker.ts`,
 * and the two questions only a document can answer.
 */
export {
  createPullTracker,
  DEFAULT_PULL_GEOMETRY,
  type PullGeometry,
  type PullPhase,
  type PullPoint,
  type PullTracker,
  type PullUpdate,
  resistPull,
} from "./pull-tracker";

/**
 * The attribute a host puts on a subtree the gesture must keep its hands off.
 *
 * An escape hatch with a name, because the ancestor walk below cannot recognise
 * every reason a region wants its own vertical drags — a signature pad, a map,
 * a slider. `data-pull-refresh="off"` says so in the markup, where the person
 * building that region is already looking.
 */
export const PULL_REFRESH_OPT_OUT_ATTR = "data-pull-refresh";

/** Whether `element` can scroll vertically and is not already at its top. */
function scrolledPastTop(element: Element): boolean {
  return element.scrollTop > 0 && element.scrollHeight > element.clientHeight;
}

/**
 * Whether something between `target` and `boundary` should keep this gesture.
 *
 * Walks the ancestor chain and answers yes for the two cases that would
 * otherwise refresh the page out from under somebody who was reading: a nested
 * scroller that is scrolled DOWN (pulling in it scrolls it back up — that is
 * its gesture, not ours), and an explicit opt-out.
 *
 * A horizontal rail is deliberately NOT a blocker, though a revision of this
 * file briefly made one. Testing a rail's RESTING `scrollLeft` does not
 * describe the case worth catching — a diagonal flick along a shelf happens at
 * `scrollLeft === 0` — and it punishes the wrong person: a rail left scrolled
 * minutes ago would refuse every deliberate vertical pull started inside it,
 * for good, since a vertical drag cannot scroll it back. In a storefront that
 * is not only carousels: a legal document, a help page's code block and a plan
 * comparison table are all `overflow-x: auto`. The diagonal flick belongs in
 * {@link createPullTracker}'s claim angle, where the argument actually lives.
 *
 * A nested scroller sitting AT its top is deliberately not a blocker: it has
 * nowhere to go, so the pull belongs to the page, which is what makes the
 * gesture work on a short list inside a long screen.
 */
export function pullBlockedBy(target: EventTarget | null, boundary: Element | null): boolean {
  let node = target instanceof Element ? target : null;
  while (node !== null) {
    if (node.getAttribute(PULL_REFRESH_OPT_OUT_ATTR) === "off") return true;
    if (scrolledPastTop(node)) return true;
    if (node === boundary) return false;
    node = node.parentElement;
  }
  return false;
}

/** Whether the document itself is scrolled to the very top. */
export function documentAtTop(): boolean {
  if (typeof document === "undefined") return false;
  const root = document.scrollingElement ?? document.documentElement;
  return (root?.scrollTop ?? 0) <= 0;
}
