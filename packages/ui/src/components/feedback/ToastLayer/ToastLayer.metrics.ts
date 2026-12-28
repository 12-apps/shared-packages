/** What both renderers draw the toast with: px, ratios and alphas. */
export const TOAST_LAYER_EDGE_GAP = 12;

export const TOAST_SURFACE = {
  radius: 12,
  shadow: { y: 10, blur: 28, alpha: 0.28 },
  enterMs: 160,
  enterFromY: -8,
} as const;

/** The turned-over palette's alphas, all of the card's ink. */
export const TOAST_INVERSE_ALPHA = {
  secondary: 0.72,
  disabledText: 0.5,
  divider: 0.24,
  hover: 0.08,
  selected: 0.16,
  focus: 0.24,
  disabled: 0.4,
  disabledBackground: 0.12,
} as const;

export const TOAST_GLYPH_SIZE = 20;
export const TOAST_SPINNER_SIZE = 18;
/** The least a button in the card is, across and down. */
export const TOAST_BUTTON_MIN = 40;
