import type { ReactNode } from "react";

/*
 * The cell config, as data: what a list declares and the tracks it asks for,
 * shared by the web cells (list-card-cells.tsx re-exports them) and the native
 * list. No MUI, no DOM (ADR 0497: moved here, never copied).
 */

/**
 * THE CELL CONFIG — the list declares its columns once, every row obeys them.
 *
 * The row used to name its middle slots: a title, a subtitle beneath it, then
 * labelled `meta` pairs, then a value, then a status. That vocabulary was the
 * mistake twice over. It reads as a description of every list, and no list is
 * quite that shape — so a consumer wanting a date over a time, or an order
 * number over the client who placed it, had to pick whichever named slot was
 * least wrong and take its styling with it. And because each row decided its own
 * content, alignment across a list was a convention the rows could break.
 *
 * So cells are CONFIGURED, the way a data grid's columns are: the list declares
 * them once, and every card renders the same columns in the same tracks from its
 * own row. Two cards cannot disagree about the shape of the list, because
 * neither of them is deciding it.
 *
 * THE SECOND LINE IS AN OPTION, NOT A SUBTITLE. `secondary` is not "the small
 * grey text under the title" — it is the cell's second line, for whatever pairs
 * naturally in this list: date over time, name over e-mail, pedido over cliente.
 * It carries no meaning the config did not put there, and a cell that wants one
 * line simply omits it.
 */
export interface ListCardCellConfig<T extends Record<string, unknown> = Record<string, unknown>> {
  /** Stable key. Also the cell's `data-slot`, so a test can find it by name. */
  id: string;
  /** The cell's first line, from the row. */
  primary: (row: T) => ReactNode;
  /** An optional second line beneath it. Anything that pairs with the first. */
  secondary?: (row: T) => ReactNode;
  /**
   * Which edge the lines sit on. `end` is what a column of numbers wants, so its
   * digits line up with the values above and below it — and it switches the cell
   * to tabular figures, since nothing else ever asks for that alignment.
   */
  align?: "start" | "center" | "end";
  /**
   * This cell's track, as a `grid-template-columns` entry. Defaults to an even
   * share of the spare width.
   *
   * A cell holding a number usually wants `max-content`: the rail is then as
   * wide as the widest amount in the list and no wider, and its right edge does
   * not move when a longer row arrives.
   */
  width?: string;
  /** Emphasise the first line — for the one figure the row is really about. */
  strong?: boolean;
  /**
   * OPT-IN: keep this cell when the row stacks (below `STACK_BREAK`), on the
   * second line under the title, left of the value. Off by default: a stacked
   * row keeps only the title and the value, and every other cell waits for the
   * expandable body. A list turns it on for the one fact a phone reader must
   * still see on the face (for example a date and its source). Only the
   * first such cell is kept, and never the first cell or the value cell, which
   * already have their places.
   */
  keepWhenStacked?: boolean;
}

/** The default track: an even share of whatever width the row has spare. */
export const DEFAULT_CELL_WIDTH = "minmax(0, 1fr)";

/** The tracks a cell config asks for, in order. */
export function cellTracks(cells: readonly ListCardCellConfig<never>[] | undefined): string[] {
  return (cells ?? []).map((cell) => cell.width ?? DEFAULT_CELL_WIDTH);
}

/** The first cell's track in the compact band, when it left its width to us. */
const COMPACT_FIRST_CELL_WIDTH = "minmax(0, 2fr)";

/**
 * The tracks in the COMPACT band (`COMPACT_BREAK`): the same, except that the
 * first cell — the one that names the record — takes a double share of the
 * spare width. Narrow, an even share left every name at "Sab…" beside a date
 * column with room to spare. A first cell that declared its own `width` keeps
 * it: the list asked for that track, and only the default is ours to change.
 */
export function compactCellTracks(cells: readonly ListCardCellConfig<never>[] | undefined): string[] {
  return cellTracks(cells).map((track, index) =>
    index === 0 && cells?.[0]?.width == null ? COMPACT_FIRST_CELL_WIDTH : track,
  );
}
