/** Folded or open: the folded mode's one state (`./attention-collapsible`). */
import { useEffect, useRef, useState } from 'react';

import { focusAfterFold } from './focus-after-fold';

/** How long "nothing to see" stays before the button folds itself back. */
export const EMPTY_NOTE_MS = 4000;

/**
 * Folded or open, and when it folds by itself: when what waited is all gone,
 * and a few seconds after "nothing to see".
 *
 * Focus follows only the reader's own taps: opening lands on the button (on the
 * "−" when nothing waits), folding with the "−" lands back on the tab. A fold
 * of its own leaves focus where it is — the reader did not ask for it.
 */
export function useCollapse(count: number): {
  readonly open: boolean;
  readonly expand: () => void;
  readonly collapse: () => void;
} {
  const [open, setOpen] = useState(false);
  const before = useRef(count);
  const focusAfter = useRef<'open' | 'folded' | null>(null);
  useEffect(() => {
    const had = before.current;
    before.current = count;
    // The last one left while it was open: there is nothing left to show.
    if (open && had > 0 && count === 0) setOpen(false);
  }, [count, open]);
  useEffect(() => {
    if (!open || count > 0) return undefined;
    const fold = setTimeout(() => setOpen(false), EMPTY_NOTE_MS);
    return () => clearTimeout(fold);
  }, [open, count]);
  useEffect(() => {
    const target = focusAfter.current;
    focusAfter.current = null;
    if (target !== null) focusAfterFold(target);
  }, [open]);
  return {
    open,
    expand: () => {
      focusAfter.current = 'open';
      setOpen(true);
    },
    collapse: () => {
      focusAfter.current = 'folded';
      setOpen(false);
    },
  };
}
