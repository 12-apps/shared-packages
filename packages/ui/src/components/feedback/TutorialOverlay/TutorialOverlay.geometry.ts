import { placeTutorialCard } from './TutorialOverlay.placement';

export const getElementBounds = (selector: string): globalThis.DOMRect | null =>
  document.querySelector(selector)?.getBoundingClientRect() ?? null;

/** The card against the target, kept inside the window (`placeTutorialCard`, shared with native). */
export const calculateTooltipPosition = (
  targetBounds: globalThis.DOMRect,
  tooltipBounds: globalThis.DOMRect,
  placement: string,
  /** The clearance around the target, in px — the caller reads it through `remPx`. */
  padding: number,
) =>
  // The window as a box at the origin; a `DOMRect` takes its size positionally.
  placeTutorialCard(targetBounds, tooltipBounds, placement, padding, new DOMRect(0, 0, window.innerWidth, window.innerHeight));
