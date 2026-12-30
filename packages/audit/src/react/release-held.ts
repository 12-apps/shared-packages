/**
 * Which held lines of a table to let go of, so that it fits its box.
 *
 * No layout read and no component here: the caller says whether the table
 * overflows now, and how to let one line go.
 */

/** A line of the table with a piece held on one line. */
export interface HeldLine {
  /** The held piece's width now, or `null` while its hold does not apply (a narrower table wraps it). */
  width(): number | null;
  /** Lets the piece go, or holds it again. Drawn before it returns, so the next read of the table sees it. */
  release(released: boolean): void;
}

/**
 * Lets go of the held pieces a table cannot fit, widest first, until it no
 * longer scrolls sideways, and holds every other piece as before.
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
export function releaseHeldLines(overflows: () => boolean, lines: Iterable<HeldLine>): void {
  const all = [...lines];
  for (const line of all) line.release(false);
  if (!overflows()) return;
  const held = all
    .map((line) => ({ line, width: line.width() }))
    .filter((piece): piece is { line: HeldLine; width: number } => piece.width !== null)
    .sort((a, b) => b.width - a.width);
  for (const { line } of held) {
    line.release(true);
    if (!overflows()) return;
  }
}
