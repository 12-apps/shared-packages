/** Numbers both renderers read: px. */
export const PHONE_INPUT_TEXT = { letterSpacing: 0.5 } as const;
export const PHONE_INPUT_MENU = { maxHeight: 400 } as const;

/**
 * What the web takes from MUI's type scale and small icon, and the native field
 * draws by number: `h6` for the field's flag, `h5` for an option's, `body2` for
 * the dial code. The paddings are steps of the theme's spacing.
 */
export const PHONE_INPUT_SELECTOR = {
  flagSize: 20,
  dialSize: 14,
  arrowSize: 20,
  paddingX: 1,
  paddingY: 0.5,
  gap: 0.5,
} as const;
export const PHONE_INPUT_OPTION = { flagSize: 24 } as const;
