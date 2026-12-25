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
  /**
   * Where the arrow's centre sits along the card's edge that faces the target,
   * in px from the card's start (its left on top and bottom, its top on left
   * and right): the target's centre, kept inside the card. `null` on no side.
   */
  arrow: number | null;
  /**
   * The tallest the card may be where it went, in px: on top or bottom the
   * room between the target and the viewport's edge, else the viewport less
   * both clearances. A card capped to it never covers its own target, unless
   * no side has room for its `leastHeight`: then it is the viewport less both
   * clearances, and the card goes over its target.
   */
  maxHeight: number;
}

export interface TutorialPlaceOptions {
  /** How far the arrow's centre stays from the card's corners, in px. */
  arrowInset?: number;
  /**
   * The caller caps the card at `maxHeight` (its body scrolls), so the card is
   * placed at that height rather than clamped over its target. Off, a card too
   * tall for every side keeps its height and is clamped inside the viewport.
   */
  fitsToRoom?: boolean;
  /**
   * With `fitsToRoom`, the least height that keeps every control of the card
   * in reach, in px: what is not its scrolling body, as measured, and a little
   * of the body. A side with less room than that (or than the whole card, when
   * it is shorter) gives way to one with enough; with none, the card is capped
   * at the viewport less both clearances and clamped inside it, over its
   * target, with no arrow: a control out of reach is worse than a hidden target.
   */
  leastHeight?: number;
}

type Side = 'top' | 'bottom' | 'left' | 'right';

const OPPOSITE: Record<Side, Side> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };

const isSide = (placement: string): placement is Side => placement in OPPOSITE;

const SIDES: Side[] = ['top', 'bottom', 'left', 'right'];

/** The free space on each side of the target, inside the viewport. */
const spacesAround = (target: TutorialBox, viewport: TutorialSize): Record<Side, number> => ({
  top: target.top,
  bottom: viewport.height - (target.top + target.height),
  left: target.left,
  right: viewport.width - (target.left + target.width),
});

// With placement 'auto', the side with the most free space around the target
// wins; on a tie the first of top, bottom, left, right.
const pickPlacement = (target: TutorialBox, viewport: TutorialSize): string =>
  Object.entries(spacesAround(target, viewport)).reduce((a, b) => (b[1] > a[1] ? b : a))[0];

/** Whether the card fits on `side`: the clearance from the target and from the viewport's edge both kept. */
const fitsOn = (side: Side, spaces: Record<Side, number>, tooltip: TutorialSize, padding: number): boolean =>
  spaces[side] >= (side === 'top' || side === 'bottom' ? tooltip.height : tooltip.width) + 2 * padding;

// A side asked for with no room for the card would be clamped over its own
// target: the opposite side takes it when the card fits there, else the first
// side the card fits on, else the side with the most room.
const sideFor = (placement: string, target: TutorialBox, tooltip: TutorialSize, padding: number, viewport: TutorialSize): string => {
  if (placement === 'auto') return pickPlacement(target, viewport);
  if (!isSide(placement)) return placement;
  const spaces = spacesAround(target, viewport);
  const tried: Side[] = [placement, OPPOSITE[placement], 'top', 'bottom', 'left', 'right'];
  return tried.find((side) => fitsOn(side, spaces, tooltip, padding)) ?? pickPlacement(target, viewport);
};

// The card's top on `side`: above or below the target, else centred on it.
const topOn = (side: Side, target: TutorialBox, tooltip: TutorialSize, padding: number): number => {
  if (side === 'top') return target.top - tooltip.height - padding;
  if (side === 'bottom') return target.top + target.height + padding;
  return target.top + target.height / 2 - tooltip.height / 2;
};

// The card's left on `side`: beside the target, else centred on it.
const leftOn = (side: Side, target: TutorialBox, tooltip: TutorialSize, padding: number): number => {
  if (side === 'left') return target.left - tooltip.width - padding;
  if (side === 'right') return target.left + target.width + padding;
  return target.left + target.width / 2 - tooltip.width / 2;
};

const offsetFor = (
  placement: string,
  target: TutorialBox,
  tooltip: TutorialSize,
  padding: number,
): { top: number; left: number } => {
  if (!isSide(placement)) return { top: 0, left: 0 };
  const top = topOn(placement, target, tooltip, padding);
  const left = leftOn(placement, target, tooltip, padding);
  return { top, left };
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

const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(value, high));

// A card clamped sideways no longer has the target at its centre: the arrow
// follows the target's centre, `inset` short of the card's corners.
const arrowFor = (
  placement: string,
  target: TutorialBox,
  tooltip: TutorialSize,
  position: { top: number; left: number },
  inset: number,
): number | null => {
  if (!isSide(placement)) return null;
  const across = placement === 'top' || placement === 'bottom';
  const centre = across ? target.left + target.width / 2 - position.left : target.top + target.height / 2 - position.top;
  const length = across ? tooltip.width : tooltip.height;
  // A card shorter than two insets keeps its arrow at its middle.
  const edge = Math.min(inset, length / 2);
  return clamp(centre, edge, length - edge);
};

/** The room for the card's height on `placement`, both clearances kept (never below 0). */
const roomFor = (placement: string, target: TutorialBox, viewport: TutorialSize, padding: number): number => {
  const tall = placement === 'top' || placement === 'bottom' ? spacesAround(target, viewport)[placement] : viewport.height;
  return Math.max(0, tall - 2 * padding);
};

/** Whether `side` holds the card capped to its room at `least` tall: above or below, that room; beside, its width. */
const holds = (side: Side, target: TutorialBox, tooltip: TutorialSize, least: number, padding: number, viewport: TutorialSize): boolean =>
  side === 'top' || side === 'bottom'
    ? roomFor(side, target, viewport, padding) >= least
    : fitsOn(side, spacesAround(target, viewport), tooltip, padding) && roomFor(side, target, viewport, padding) >= least;

// The side `sideFor` took, unless its room is short of the card's least
// height: then the opposite side, else the first that holds it, else `null`.
const roomySide = (side: string, target: TutorialBox, tooltip: TutorialSize, least: number, padding: number, viewport: TutorialSize): string | null => {
  if (roomFor(side, target, viewport, padding) >= least) return side;
  const tried = isSide(side) ? [OPPOSITE[side], ...SIDES] : SIDES;
  return tried.find((other) => holds(other, target, tooltip, least, padding, viewport)) ?? null;
};

/**
 * The card's top-left, the side it took, where its arrow points and how tall
 * it may be there. `padding` is the clearance around the target and from the
 * viewport's edges, in px. A side asked for that has no room for the card
 * gives way to the opposite one (`sideFor`).
 */
export const placeTutorialCard = (
  target: TutorialBox,
  tooltip: TutorialSize,
  placement: string,
  padding: number,
  viewport: TutorialSize,
  { arrowInset = 0, fitsToRoom = false, leastHeight = 0 }: TutorialPlaceOptions = {},
): TutorialPlaced => {
  const asked = sideFor(placement, target, tooltip, padding, viewport);
  const least = fitsToRoom ? Math.min(tooltip.height, leastHeight) : 0;
  const roomy = roomySide(asked, target, tooltip, least, padding, viewport);
  const finalPlacement = roomy ?? asked;
  // No side holds it: the whole viewport less both clearances, as for a card on no side.
  const maxHeight = roomy === null ? Math.max(0, viewport.height - 2 * padding) : roomFor(finalPlacement, target, viewport, padding);
  const card = fitsToRoom ? { width: tooltip.width, height: Math.min(tooltip.height, maxHeight) } : tooltip;
  const position = clampToViewport(offsetFor(finalPlacement, target, card, padding), card, viewport, padding);

  return {
    position,
    placement: finalPlacement,
    // A card over its target points at nothing.
    arrow: roomy === null ? null : arrowFor(finalPlacement, target, card, position, arrowInset),
    maxHeight,
  };
};

/**
 * Whether the card where `placeTutorialCard` put it, at the height it is
 * capped to there, lies over any of its target: a side too narrow for the
 * card's width lets the viewport's edge pull it over. Touching edges do not
 * cover. Native draws no arrow then; the web's placement is unchanged.
 */
export function coversTarget(placed: TutorialPlaced, card: TutorialSize, target: TutorialBox): boolean {
  const { top, left } = placed.position;
  const bottom = top + Math.min(card.height, placed.maxHeight);
  return left < target.left + target.width && target.left < left + card.width && top < target.top + target.height && target.top < bottom;
}
