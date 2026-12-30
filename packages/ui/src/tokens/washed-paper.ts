import { alpha, blend } from './color';

/** `share` of `tint` as one flat layer, to paint over a paper that stays. */
export const washLayer = (tint: string, share: number): string => {
  const wash = alpha(tint, share);
  return `linear-gradient(${wash}, ${wash})`;
};

/** A paper with `share` of `tint` over it, as the one opaque colour the two make. */
export const washedPaper = (paper: string, tint: string, share: number): string => blend(paper, tint, share);
