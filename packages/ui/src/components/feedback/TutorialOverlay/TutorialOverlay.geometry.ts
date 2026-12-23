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
  placeTutorialCard(targetBounds, tooltipBounds, placement, padding, {
    width: window.innerWidth,
    height: window.innerHeight,
  });
