/** The bubble's numbers, read by both builds. All in design px. */

export const TOOLTIP_SIZES = {
  sm: { fontSize: 12, paddingY: 4, paddingX: 8 },
  md: { fontSize: 14, paddingY: 6, paddingX: 12 },
  lg: { fontSize: 16, paddingY: 8, paddingX: 16 },
} as const;

/** Any other size is drawn as `md`. */
export const tooltipSize = (size: string | undefined): (typeof TOOLTIP_SIZES)[keyof typeof TOOLTIP_SIZES] =>
  TOOLTIP_SIZES[size as keyof typeof TOOLTIP_SIZES] ?? TOOLTIP_SIZES.md;

export const TOOLTIP_MAX_WIDTH = 300;

export const TOOLTIP_WEIGHT = 500;
