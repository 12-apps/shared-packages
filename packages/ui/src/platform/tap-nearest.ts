/** Marks an invisible touch area that reaches past the control it belongs to (web): a `<label for>` it. */
export const TAP_AREA_ATTRIBUTE = 'data-tap-area';

/** How far a point is from the middle of an element. */
const distanceTo = (element: Element, x: number, y: number): number => {
  const box = element.getBoundingClientRect();
  return Math.hypot(x - (box.left + box.width / 2), y - (box.top + box.height / 2));
};

/**
 * The touch area a point belongs to (web): of the areas that overlap under it,
 * the one whose middle is nearest. Rows closer together than their touch areas
 * are tall overlap, and the browser would give the whole overlap to the later
 * row. `own` is the area the browser chose, and wins a tie.
 */
export function nearestTapArea(own: HTMLLabelElement, x: number, y: number): HTMLLabelElement {
  const under = own.ownerDocument.elementsFromPoint?.(x, y) ?? [];
  return under
    .filter((element): element is HTMLLabelElement => element instanceof HTMLLabelElement && element.hasAttribute(TAP_AREA_ATTRIBUTE))
    .reduce((best, area) => (distanceTo(area, x, y) < distanceTo(best, x, y) ? area : best), own);
}
