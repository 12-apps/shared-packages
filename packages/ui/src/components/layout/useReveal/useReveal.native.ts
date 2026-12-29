import * as React from 'react';

import type { Field } from '../../../platform/focused-field.native';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { followIn, revealIn, type FollowOptions, type RevealIn } from '../../../platform/reveal-block.native';
import { useScrollersAround } from '../../../platform/scroll-scope.native';
import type { RevealInset, RevealOptions } from '../../../utils/reveal-block.core';

export type { FollowOptions, RevealInset, RevealOptions };

export interface UseReveal {
  /** Scrolls just enough for the block to read whole, and not at all when it already does. */
  revealBlock: (block: Field | null, options?: RevealOptions) => void;
  /** The same now, and again as the block or a `watch`ed one changes size. Answers a function that stops it. */
  followBlock: (block: Field | null, options?: FollowOptions) => () => void;
}

const nothing = (): void => undefined;

/** `revealBlock` and `followBlock` in the library's scrollers around the caller. Stable while it stays in them. */
export function useReveal(): UseReveal {
  const around = useScrollersAround();
  const reduced = React.useRef(true);
  const reducedNow = useReducedMotion();
  React.useEffect(() => {
    reduced.current = reducedNow;
  }, [reducedNow]);
  return React.useMemo(() => {
    const where = (): RevealIn => ({ nodes: around.map(({ current }) => current.node), animated: !reduced.current });
    return {
      revealBlock: (block, options = {}) => {
        if (block !== null) void revealIn(where(), block, options);
      },
      followBlock: (block, options = {}) => (block === null ? nothing : followIn(where(), block, options)),
    };
  }, [around]);
}
