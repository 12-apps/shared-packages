/**
 * The measuring half of `revealBlock`, with no renderer behind it: the gap,
 * the insets' shapes and the one decision of how far to scroll, which the web
 * file (`./reveal-block`) and the native build both read.
 */

/** The breathing room kept between the revealed block and the inset edge, in px. */
export const REVEAL_GAP = 12;

/** How long `followBlock` keeps following a block that is still settling, in ms. */
export const REVEAL_SETTLE_MS = 2000;

/** A vertical edge in viewport coordinates. */
export interface RevealBox {
  top: number;
  bottom: number;
}

/** An inset in px: a number, or a function read at every reveal (a bar whose height changes). */
export type RevealInset = number | (() => number);

/** What `revealBlock` and `followBlock` take. */
export interface RevealOptions {
  /** Px a sticky header covers at the top of the scroller. Default 0. */
  topInset?: RevealInset;
  /** Px a sticky action bar covers at the bottom of the scroller. Default 0. */
  bottomInset?: RevealInset;
  /** Px kept between the block and the inset edge. Default {@link REVEAL_GAP}. */
  gap?: number;
}

/**
 * How far to scroll so `box` reads whole inside `view`: `0` when it already
 * does, the distance that puts its end `gap` above the view's end when it fits,
 * and the distance that puts its top `gap` under the view's top when it is
 * taller than the view. Positive scrolls down. Pure, so the three outcomes are
 * asserted without a browser.
 */
export function revealDelta(box: RevealBox, view: RevealBox, gap: number = REVEAL_GAP): number {
  if (box.top >= view.top && box.bottom <= view.bottom) return 0;
  const fits = box.bottom - box.top + 2 * gap <= view.bottom - view.top;
  return fits ? box.bottom - (view.bottom - gap) : box.top - (view.top + gap);
}
