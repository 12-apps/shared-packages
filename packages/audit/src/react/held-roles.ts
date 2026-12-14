/**
 * Letting go of the actor line's role holds a laid-out table cannot fit.
 *
 * The line itself (the held "word · ROLE" piece) is drawn in
 * `actor-columns.tsx`; this is the part that asks the browser, apart so the
 * column declarations stay free of layout reads.
 */
import { useEffect } from 'react';

/** The attribute {@link releaseHeldRoles} sets on a line whose hold it lets go. */
export const AUDIT_RELEASED_ATTR = 'data-audit-released';

/** Whether the table is wider than the box it sits in, so it scrolls sideways. */
function tableOverflows(frame: HTMLElement): boolean {
  const table = frame.querySelector('table');
  return !!table && table.getBoundingClientRect().width > frame.getBoundingClientRect().width + 0.5;
}

/**
 * Lets go of the held "word · ROLE" pieces a table cannot fit, widest first,
 * until it no longer scrolls sideways, and holds every other piece as before.
 *
 * A held piece cannot wrap, so the widest one sets the column's narrowest
 * width. Whether the table still fits depends on every other column's words
 * and the type's size, which only the laid-out table knows: no rule on the
 * piece's length matches it (measured: a 46-character email scrolled a 906 px
 * table while a wider 53-character name fit a 940 px one). So the table is
 * asked. A released line breaks inside the name at the column's edge, the
 * role still on the word's tail; a table that fits keeps every hold, exactly
 * as it was drawn before.
 */
export function releaseHeldRoles(frame: HTMLElement): void {
  const lines = [...frame.querySelectorAll<HTMLElement>('[data-audit-actor-line]')];
  for (const line of lines) line.removeAttribute(AUDIT_RELEASED_ATTR);
  if (!tableOverflows(frame)) return;
  const held = lines
    .map((line) => ({ line, piece: line.querySelector<HTMLElement>('[data-audit-keep-whole]') }))
    .filter(({ piece }) => piece !== null && getComputedStyle(piece).whiteSpace === 'nowrap')
    .map(({ line, piece }) => ({ line, width: piece?.getBoundingClientRect().width ?? 0 }))
    .sort((a, b) => b.width - a.width);
  for (const { line } of held) {
    line.setAttribute(AUDIT_RELEASED_ATTR, '');
    if (!tableOverflows(frame)) return;
  }
}

/**
 * Keeps {@link releaseHeldRoles} answering for `frame` while it is mounted:
 * again whenever the frame or its table changes size (a narrower screen, a
 * new page of rows, another type size). Once per frame, outside the resize
 * callback, so its own changes never loop.
 */
export function useReleaseHeldRoles(frame: HTMLElement | null): void {
  useEffect(() => {
    if (!frame || typeof ResizeObserver === 'undefined') return undefined;
    let pending = 0;
    const run = (): void => {
      pending = 0;
      releaseHeldRoles(frame);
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
  }, [frame]);
}
