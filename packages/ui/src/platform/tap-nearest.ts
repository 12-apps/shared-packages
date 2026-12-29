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

/** Part of a touch area itself, not of the control drawn over it. */
const isInvisible = (element: Element): boolean => element.closest(`[${TAP_AREA_ATTRIBUTE}]`) !== null;

/** What is under a point, topmost first: nothing without hit testing (jsdom). */
function under(area: HTMLElement, x: number, y: number): Element[] {
  // Inside a shadow root the document sees only the host.
  const root = area.getRootNode() as Document | ShadowRoot;
  return root.elementsFromPoint?.(x, y) ?? [];
}

/** The nearest point a browser can look at: it finds nothing outside the viewport. */
const within = (value: number, size: number): number => Math.min(Math.max(value, 0), size - 1);

/**
 * Whether the middle of an area's control is in sight, or, past the edge of the
 * viewport, the part of it nearest the middle. The invisible area of a neighbour
 * covers nothing, so it is looked through.
 */
function isInSight(area: HTMLLabelElement): boolean {
  const box = area.getBoundingClientRect();
  const { innerWidth, innerHeight } = window;
  const past = box.right <= 0 || box.bottom <= 0 || box.left >= innerWidth || box.top >= innerHeight;
  // jsdom gives every box no size, and no place either.
  if (past && box.height > 0) return false;
  const x = within(box.left + box.width / 2, innerWidth);
  const y = within(box.top + box.height / 2, innerHeight);
  const top = under(area, x, y).find((element) => areaOf(element) === area || !isInvisible(element));
  return !top || areaOf(top) === area;
}

/**
 * The touch area a point belongs to (web): of the areas that overlap under it,
 * the one whose middle is nearest. Rows closer together than their touch areas
 * are tall overlap, and the browser would give the whole overlap to the later
 * row. `own` is the area the browser chose, and wins a tie.
 *
 * Only a control in sight answers, `own` included: an area reaches past the
 * dialog, sticky header or scroller edge that hides its control, and a press
 * there must not work it. Of a control whose middle is hidden, the drawing
 * still in sight answers. The search also ends at the first thing that is not
 * one of these switches. `undefined` when nobody answers.
 */
export function nearestTapArea(own: HTMLLabelElement, x: number, y: number): HTMLLabelElement | undefined {
  let best = isInSight(own) ? own : undefined;
  let drawn: HTMLLabelElement | undefined;
  for (const element of under(own, x, y)) {
    const area = areaOf(element);
    if (!area) break;
    if (!isInvisible(element)) drawn ??= area;
    const nearer = !best || distanceTo(area, x, y) < distanceTo(best, x, y);
    if (nearer && (area === drawn || isInSight(area))) best = area;
  }
  return best;
}
