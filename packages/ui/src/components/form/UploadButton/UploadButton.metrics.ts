/**
 * The numbers both renderers read (see `NATIVE.md`, "Numbers"): design px, or
 * spacing units where the name says so.
 */

/**
 * The tints the dropzone and the ghost button have always drawn — 0x0A, 0x05
 * and 0x08 out of 0xFF — as `alpha()` opacities. They were hex-alpha suffixes
 * glued onto `palette.primary.main`, which only works while the palette colour
 * is a six-digit hex: an `rgb(…)` primary produced an invalid colour and no
 * tint at all.
 */
export const UPLOAD_TINT = { dragOver: 0x0a / 0xff, hover: 0x05 / 0xff, ghostHover: 0x08 / 0xff } as const;

export const UPLOAD_DROPZONE = {
  borderWidth: 2,
  /** In the theme's base radius. */
  radiusFactor: 2,
  paddingUnits: 3,
  disabledOpacity: 0.6,
  iconSize: 48,
  iconGapUnits: 2,
  labelGapUnits: 1,
} as const;

/** The bar, the caption under it, and the helper or error line. */
export const UPLOAD_FEEDBACK = { barGapUnits: 1, textGapUnits: 0.5 } as const;
