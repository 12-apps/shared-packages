/** Numbers both renderers read, in px unless the name says otherwise. */
export const TOAST = {
  radiusUnits: 1.5,
  /** Between the action and the close button. */
  actionGapUnits: 1,
  spinner: 20,
} as const;

export const TOAST_GLASS = {
  paperAlpha: 0.1,
  borderAlpha: 0.2,
  borderWidth: 1,
  blur: 20,
} as const;

/**
 * What the web gets from MUI without saying it: its standard `Alert`, its small
 * `Button` and its small `IconButton`. Only the native half reads these.
 */
export const TOAST_ALERT = {
  paddingVertical: 6,
  paddingHorizontal: 16,
  /** The severity's `light`, toward the page for the fill and away from it for the words. */
  fillShift: 0.9,
  inkShift: 0.6,
  icon: {
    size: 24,
    /** The outlined glyph MUI falls back to when a variant brings none. */
    fallbackSize: 22,
    marginRight: 12,
    paddingVertical: 7,
    opacity: 0.9,
  },
  message: { paddingVertical: 8 },
  action: { paddingTop: 4, paddingLeft: 16, marginRight: -8 },
} as const;

export const TOAST_BUTTON = {
  minWidth: 64,
  paddingVertical: 4,
  paddingHorizontal: 5,
  radius: 4,
  fontSize: 13,
  lineHeight: 1.75,
  letterSpacingEm: 0.02857,
  washAlpha: 0.08,
  /** Brings both buttons to a 44px touch; the halves that face each other meet in the gap. */
  hitSlop: { top: 7, bottom: 7, left: 7, right: 4 },
} as const;

export const TOAST_CLOSE = {
  padding: 5,
  icon: 20,
  washAlpha: 0.08,
  hitSlop: { top: 7, bottom: 7, left: 4, right: 10 },
} as const;
