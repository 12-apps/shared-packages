/** Marks an invisible touch area that reaches past the control it belongs to (web): a `<label for>` it. */
export const TAP_AREA_ATTRIBUTE = 'data-tap-area';

/** How far a point is from the middle of an element. */
const distanceTo = (element: Element, x: number, y: number): number => {
  const box = element.getBoundingClientRect();
  return Math.hypot(x - (box.left + box.width / 2), y - (box.top + box.height / 2));
};

const isTapArea = (element: Element | null | undefined): element is HTMLLabelElement =>
  element instanceof HTMLLabelElement && element.hasAttribute(TAP_AREA_ATTRIBUTE);

/** The area an element is, is inside, or is drawn over: the area comes first beside the control it belongs to. */
function areaOf(element: Element): HTMLLabelElement | undefined {
  for (let node: Element | null = element; node; node = node.parentElement) {
    if (isTapArea(node)) return node;
    const first = node.parentElement?.firstElementChild;
    if (isTapArea(first)) return first;
  }
  return undefined;
}

/**
 * The touch area a point belongs to (web): of the areas that overlap under it,
 * the one whose middle is nearest. Rows closer together than their touch areas
 * are tall overlap, and the browser would give the whole overlap to the later
 * row. `own` is the area the browser chose, and wins a tie.
 *
 * Only areas a finger can really meet compete: the search goes down from the
 * top and ends at the first thing that is not one of these switches, so one
 * behind a dialog or a sticky header is never pressed.
 */
export function nearestTapArea(own: HTMLLabelElement, x: number, y: number): HTMLLabelElement {
  let best = own;
  for (const element of own.ownerDocument.elementsFromPoint?.(x, y) ?? []) {
    const area = areaOf(element);
    if (!area) break;
    if (distanceTo(area, x, y) < distanceTo(best, x, y)) best = area;
  }
  return best;
}
