import type { InteractiveTooltipVariant } from './InteractiveTooltip.base';

/** The bubble's numbers that `Tooltip.metrics.ts` has not, read by both builds. Lengths in design px. */

export const RADIUS_UNITS = 1;

interface Drop {
  y: number;
  blur: number;
  alpha: number;
}

export const SHADOWS: Record<InteractiveTooltipVariant, Drop> = {
  default: { y: 4, blur: 12, alpha: 0.3 },
  dark: { y: 6, blur: 16, alpha: 0.5 },
  light: { y: 4, blur: 16, alpha: 0.15 },
  glass: { y: 8, blur: 32, alpha: 0.12 },
};

/** The share of its ink in the border of each variant that has one. */
export const BORDER_ALPHA = { dark: 0.1, light: 0.4, glass: 0.3 } as const;

export const GLOW = { blur: 15, spread: 3, alpha: 0.4 } as const;

/** Grown and faded at `peakAt` of the cycle, back at its end. */
export const PULSE = { durationMs: 2000, peakAt: 0.7, scale: 1.05, opacity: 0.8 } as const;
