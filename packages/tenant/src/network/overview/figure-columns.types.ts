/**
 * What `figure-columns.ts` and its device's twin both return. In a file of its
 * own, with no twin: written in the base file, a type check that reads the
 * package as a device does would look for it in the twin.
 */
export interface FigureColumns {
  /** Each column's width in px, the header's cell and every row's alike. */
  readonly widths: readonly number[];
  /** Whether the header's labels and every row's figures stand one under another instead of side by side. */
  readonly stacked: boolean;
  /** What measures the table's line, given to a box as wide as it. */
  readonly line: object;
  /** What measures a row's figure, given to its text. */
  readonly figure: (row: string, column: string) => object;
}
