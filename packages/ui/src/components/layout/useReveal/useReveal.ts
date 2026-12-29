import { followBlock, revealBlock, type FollowOptions, type RevealInset, type RevealOptions } from '../../../utils/reveal-block';

export type { FollowOptions, RevealInset, RevealOptions };

export interface UseReveal {
  /** Scrolls just enough for the block to read whole, and not at all when it already does. */
  revealBlock: (block: HTMLElement | null, options?: RevealOptions) => void;
  /** The same now, and again as the block or a `watch`ed one changes size. Answers a function that stops it. */
  followBlock: (block: HTMLElement | null, options?: FollowOptions) => () => void;
}

const ON_THE_PAGE: UseReveal = { revealBlock, followBlock };

/** `revealBlock` and `followBlock` for a screen drawn on both renderers. Stable. */
export function useReveal(): UseReveal {
  return ON_THE_PAGE;
}
