/**
 * Asking the laid-out table which actor lines it has room to hold.
 *
 * The line itself (the held "word · ROLE" piece) is drawn in
 * `actor-columns.tsx`, and the choice of which to let go is `release-held.ts`;
 * this is the part that reads the browser's layout, apart so the column
 * declarations stay free of it. React Native has a twin that does nothing
 * (`held-roles.native.ts`).
 */
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { releaseHeldLines, type HeldLine } from './release-held';

/** The lines a frame's table draws now, each added while it is mounted. */
type HeldLines = Set<HeldLine>;

/**
 * A ref for a piece both platforms draw: each hands over its own kind of
 * element, and only a browser, where it is an `HTMLElement`, runs this file.
 */
type DrawnRef = (element: unknown) => void;

/** The lines of the frame round a cell; `null` where no frame measures the table. */
export const HeldLinesContext = createContext<HeldLines | null>(null);

/** Whether the table is wider than the box it sits in, so it scrolls sideways. */
function tableOverflows(frame: HTMLElement): boolean {
  const table = frame.querySelector('table');
  return !!table && table.getBoundingClientRect().width > frame.getBoundingClientRect().width + 0.5;
}

/** Releases what `frame`'s table cannot fit, now and on every change of its size, until the returned call. */
function keepReleased(frame: HTMLElement, lines: HeldLines): (() => void) | undefined {
  if (typeof ResizeObserver === 'undefined') return undefined;
  let pending = 0;
  const run = (): void => {
    pending = 0;
    releaseHeldLines(() => tableOverflows(frame), lines);
  };
  const schedule = (): void => {
    if (!pending) pending = requestAnimationFrame(run);
  };
  const observer = new ResizeObserver(schedule);
  observer.observe(frame);
  const watchTable = (): void => {
    const table = frame.querySelector('table');
    if (table) observer.observe(table);
  };
  watchTable();
  // The table mounts after the frame (the first page loads, a view changes).
  const rows = new MutationObserver(() => {
    watchTable();
    schedule();
  });
  rows.observe(frame, { childList: true, subtree: true });
  schedule();
  return () => {
    observer.disconnect();
    rows.disconnect();
    if (pending) cancelAnimationFrame(pending);
  };
}

/**
 * For the box round the table: the ref that measures it, and the lines to
 * provide to its cells. Answers again whenever the box or its table changes
 * size (a narrower screen, a new page of rows, another type size), once per
 * frame and outside the resize callback, so its own changes never loop.
 */
export function useHeldRoles(): { lines: HeldLines; frameRef: DrawnRef } {
  const [frame, frameRef] = useState<HTMLElement | null>(null);
  const lines = useMemo<HeldLines>(() => new Set(), []);
  useEffect(() => (frame ? keepReleased(frame, lines) : undefined), [frame, lines]);
  return { lines, frameRef: frameRef as DrawnRef };
}

/**
 * For one line: whether its held piece is let go, and the ref of the line. The
 * held piece is the line's last element. `roleAlone` is true on a device only
 * (the native twin), where the role is held without the name's last word.
 */
export function useHeldRole(): { released: boolean; roleAlone: boolean; lineRef: DrawnRef } {
  const lines = useContext(HeldLinesContext);
  const [released, setReleased] = useState(false);
  const line = useRef<HTMLElement | null>(null);
  const lineRef = useCallback<DrawnRef>((element) => {
    line.current = element as HTMLElement | null;
  }, []);
  useLayoutEffect(() => {
    if (!lines) return undefined;
    const held: HeldLine = {
      width: () => {
        const piece = line.current?.lastElementChild;
        // A piece whose hold does not apply is text like the rest, not a box.
        return piece && getComputedStyle(piece).display === 'inline-block' ? piece.getBoundingClientRect().width : null;
      },
      // The table is read again right after, so the line is drawn before this returns.
      release: (next) => flushSync(() => setReleased(next)),
    };
    lines.add(held);
    return () => {
      lines.delete(held);
    };
  }, [lines]);
  return { released, roleAlone: false, lineRef };
}
