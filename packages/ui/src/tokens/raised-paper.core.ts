/**
 * WHAT A RAISED PAPER USED TO LOOK LIKE BY NIGHT, in numbers both renderers read (FUT-7379).
 *
 * The paper is plain now, so the light that told it from the page is drawn as a
 * hairline instead: the colour the whole paper had, at the same elevation.
 */
import { alpha, blend, getContrastRatio } from './color';
import { ABSOLUTE_INK } from './absolute-ink.core';

/** MUI's own `getOverlayAlpha`, for an elevation of 1 or more: the native half cannot import it. */
export const overlayAlpha = (elevation: number): number => Math.round((4.5 * Math.log(elevation + 1) + 2) * 10) / 1000;

/**
 * The white MUI lays over a dark card or table (an elevation-1 paper), there or not: a layer
 * for `inkFor`'s `on`, for an ink that does not know which of the two it is on.
 */
export const RAISED_PAPER_LIFT: readonly string[] = [alpha(ABSOLUTE_INK.white, 0), alpha(ABSOLUTE_INK.white, overlayAlpha(1))];

/** `paper` under the white MUI lays over it at `elevation`: the colour of a raised surface's edge in dark. */
export const raisedEdgeColor = (paper: string, elevation: number): string =>
  blend(paper, ABSOLUTE_INK.white, overlayAlpha(elevation));

/** How far one try strengthens an edge. */
const EDGE_STEP = 0.05;

/**
 * The alpha of a box's edge in its own `hue`, over its `fill`, by night. The
 * fill is almost the paper's own colour, so the edge is the box: it is made as
 * strong as the box read on the lighter paper MUI used to paint a dialog in.
 * On a paper that cannot be measured (a CSS variable) it stays at `least`.
 */
export function edgeStrength(hue: string, fill: string, paper: string, least: number): number {
  try {
    const washed = raisedEdgeColor(paper, 24);
    const edgeAt = (strength: number): string => blend(fill, hue, strength);
    const target = Math.max(getContrastRatio(fill, washed), getContrastRatio(edgeAt(least), washed));
    let strength = least;
    while (strength < 1 && getContrastRatio(edgeAt(strength), paper) < target) strength += EDGE_STEP;
    return Math.min(1, Number(strength.toFixed(2)));
  } catch {
    return least;
  }
}
