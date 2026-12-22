import * as React from 'react';
import type { View } from 'react-native';

import { focusOn } from '../../../platform/focus-on.native';

import { sameValues } from './Slider.values';

/** After this long with no answer, a step counts as refused and the next one starts at the focus. */
const REFUSED_AFTER_MS = 1000;

/** What one step asked the caller for. */
interface Ask {
  /** The thumb that has the focus. */
  thumb: number;
  /** The thumb the end the user holds is on, if the caller agrees. */
  held: number;
  /** The values asked for. */
  to: readonly number[];
  /** How far the caller may correct a value and still be answering. */
  slack: number;
}

/**
 * Whether `shown` can be the caller's answer to `ask`, rounded or capped, and not
 * a change of its own: the end that was passed is still about where the step left it.
 */
const answers = (shown: readonly number[], { thumb, to, slack }: Ask): boolean =>
  Math.abs((shown[thumb] ?? Infinity) - (to[thumb] ?? 0)) <= slack;

/**
 * THE END THE USER HOLDS, across the thumbs it trades places with.
 *
 * MUI moves the focus at the key press, so the next key moves the same end
 * whatever the caller answers, and whenever. Here the end is held from the key
 * press too, but the focus only goes to it once the values change: a caller that
 * refuses the step leaves the focus where it was.
 */
export function useHeldEnd(
  shown: readonly number[],
  thumbRefs: React.RefObject<Array<View | null>>,
): {
  /** The thumb a step on `thumb` moves. */
  heldFrom: (thumb: number) => number;
  asked: (ask: Ask) => void;
  forget: () => void;
} {
  const waiting = React.useRef<{ asks: Ask[]; from: readonly number[]; at: number } | null>(null);
  /** The steps of `thumb` the caller may still answer. */
  const pending = (thumb: number): Ask[] => {
    const { asks = [], at = 0 } = waiting.current ?? {};
    return asks.at(-1)?.thumb === thumb && Date.now() - at <= REFUSED_AFTER_MS ? asks : [];
  };

  React.useEffect(() => {
    const wait = waiting.current;
    const last = wait?.asks.at(-1);
    if (!wait || !last || sameValues(shown, wait.from)) return;
    waiting.current = null;
    if (last.held !== last.thumb && wait.asks.some((ask) => answers(shown, ask))) focusOn(thumbRefs.current[last.held]);
  }, [shown, thumbRefs]);

  return {
    heldFrom: (thumb) => pending(thumb).at(-1)?.held ?? thumb,
    asked: (ask) => {
      waiting.current = { asks: [...pending(ask.thumb), ask], from: shown, at: Date.now() };
    },
    forget: () => {
      waiting.current = null;
    },
  };
}
