/**
 * WHERE THE CARD GOES, FROM BOXES ALONE — no `window`, no `DOMRect`, so the web
 * (`TutorialOverlay.geometry.ts`, the window's size) and native (the overlay
 * layer's measured size) place it by the same rule.
 */

/** A box in the overlay's own frame, in px. */
export interface TutorialBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface TutorialSize {
  width: number;
  height: number;
}

export interface TutorialPlaced {
  position: { top: number; left: number };
  placement: string;
}

// With placement 'auto', the side with the most free space around the target
// wins; on a tie the first of top, bottom, left, right.
const pickPlacement = (target: TutorialBox, viewport: TutorialSize): string => {
  const spaces = {
    top: target.top,
    bottom: viewport.height - (target.top + target.height),
    left: target.left,
    right: viewport.width - (target.left + target.width),
  };

  return Object.entries(spaces).reduce((a, b) => (b[1] > a[1] ? b : a))[0];
};

const offsetFor = (
  placement: string,
  target: TutorialBox,
  tooltip: TutorialSize,
  padding: number,
): { top: number; left: number } => {
  const centredLeft = target.left + target.width / 2 - tooltip.width / 2;
  const centredTop = target.top + target.height / 2 - tooltip.height / 2;

  switch (placement) {
    case 'top':
      return { top: target.top - tooltip.height - padding, left: centredLeft };
    case 'bottom':
      return { top: target.top + target.height + padding, left: centredLeft };
    case 'left':
      return { top: centredTop, left: target.left - tooltip.width - padding };
    case 'right':
      return { top: centredTop, left: target.left + target.width + padding };
    default:
      return { top: 0, left: 0 };
  }
};

// Keeps the tooltip fully on screen, whatever the chosen side works out to.
const clampToViewport = (
  position: { top: number; left: number },
  tooltip: TutorialSize,
  viewport: TutorialSize,
  padding: number,
) => ({
  top: Math.max(padding, Math.min(position.top, viewport.height - tooltip.height - padding)),
  left: Math.max(padding, Math.min(position.left, viewport.width - tooltip.width - padding)),
});

/**
 * The card's top-left and the side it took. `padding` is the clearance around
 * the target and from the viewport's edges, in px.
 */
export const placeTutorialCard = (
  target: TutorialBox,
  tooltip: TutorialSize,
  placement: string,
  padding: number,
  viewport: TutorialSize,
): TutorialPlaced => {
  const finalPlacement = placement === 'auto' ? pickPlacement(target, viewport) : placement;
  const offset = offsetFor(finalPlacement, target, tooltip, padding);

  return {
    position: clampToViewport(offset, tooltip, viewport, padding),
    placement: finalPlacement,
  };
};
