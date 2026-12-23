/**
 * The pinned record a headerless body (cards, board, list) marks, on both
 * renderers: the row and the host's words for it.
 */

/** The pinned row and the host's words for it, handed to the headerless bodies. */
export interface PinnedMark<T> {
  row: T;
  label?: string;
}

/**
 * The pinned mark, or undefined: the shape every headerless body takes, built
 * once from the controller so the three bodies cannot disagree.
 */
export function pinnedMarkOf<T>(row: T | undefined, label: string | undefined): PinnedMark<T> | undefined {
  return row === undefined ? undefined : { row, label };
}
