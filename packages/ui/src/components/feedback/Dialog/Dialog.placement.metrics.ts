/** The numbers both `placeByWidth` renderers read; apart from `Dialog.metrics.ts`, so a `Dialog` alone carries none. */
export const DIALOG_PLACEMENT = {
  /** Under this width the paper is the screen. */
  footFromPx: 390,
  /** From this width it is the panel on the end edge; MUI's `md`. */
  endFromPx: 900,
  /** The most of the window's height the sheet at the foot takes. */
  footMaxHeightPercent: 90,
  /** From this width a `wideMedia` column width applies; MUI's `xl`. */
  wideFromPx: 1536,
  /** The close button's distance from the top and end of the content column, over it. */
  closeInsetPx: 12,
  closeZIndex: 6,
  /** The web grid's footer row: after any number of the caller's other children. */
  footerRow: 100,
} as const;

/**
 * The names a direct child of a `Dialog` with `columns` takes, spread on it:
 * `<Box {...DIALOG_COLUMN.media}>`. The footer needs none: it is the
 * `DialogActions`.
 */
export const DIALOG_COLUMN = {
  media: { 'data-dialog-column': 'media' },
  content: { 'data-dialog-column': 'content' },
  close: { 'data-dialog-column': 'close' },
} as const;
