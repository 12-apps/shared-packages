/** The numbers both `placeByWidth` renderers read; apart from `Dialog.metrics.ts`, so a `Dialog` alone carries none. */
export const DIALOG_PLACEMENT = {
  /** Under this width the paper is the screen. */
  footFromPx: 390,
  /** From this width it is the panel on the end edge; MUI's `md`. */
  endFromPx: 900,
  /** The most of the window's height the sheet at the foot takes. */
  footMaxHeightPercent: 90,
} as const;
