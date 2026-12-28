/**
 * WHAT A RAISED PAPER USED TO LOOK LIKE BY NIGHT, in numbers both renderers read (FUT-7379).
 *
 * The paper is plain now, so the light that told it from the page is drawn as a
 * hairline instead: the colour the whole paper had, at the same elevation.
 */
import { blend } from '../tokens/color';
import { ABSOLUTE_INK } from '../tokens/ink.core';

/** MUI's own `getOverlayAlpha`, for an elevation of 1 or more: the native half cannot import it. */
export const overlayAlpha = (elevation: number): number => Math.round((4.5 * Math.log(elevation + 1) + 2) * 10) / 1000;

/** `paper` under the white MUI lays over it at `elevation`: the colour of a raised surface's edge in dark. */
export const raisedEdgeColor = (paper: string, elevation: number): string =>
  blend(paper, ABSOLUTE_INK.white, overlayAlpha(elevation));
