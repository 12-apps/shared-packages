import type { SizeValue } from '../../../tokens/vocabulary';

/**
 * THE SLIDER'S NUMBERS, for both renderers.
 *
 * Everything here is design px: the web converts each through its type scale
 * (`rem`) where it reads it, and the native half lays it out as dp.
 */
export interface SliderGeometry {
  heightPx: number;
  thumbSizePx: number;
  markHeightPx: number;
}

export const SIZES: Record<SizeValue, SliderGeometry> = {
  xs: { heightPx: 4, thumbSizePx: 16, markHeightPx: 8 },
  sm: { heightPx: 6, thumbSizePx: 18, markHeightPx: 10 },
  md: { heightPx: 8, thumbSizePx: 20, markHeightPx: 12 },
  lg: { heightPx: 10, thumbSizePx: 24, markHeightPx: 14 },
  xl: { heightPx: 12, thumbSizePx: 28, markHeightPx: 16 },
};

export interface SliderLabelScale {
  fontPx: number;
  boxPx: number;
  markFont: number;
}

/** The value bubble and mark labels shrink at the two smallest sizes only. */
export const LABEL_SCALE: Record<string, SliderLabelScale> = {
  xs: { fontPx: 10, boxPx: 28, markFont: 10.4 },
  sm: { fontPx: 11, boxPx: 30, markFont: 11.2 },
};
export const LABEL_DEFAULT: SliderLabelScale = { fontPx: 12, boxPx: 32, markFont: 12 };

/** An unknown size reads as `md`, on both renderers. */
export const geometryFor = (size: string | undefined): SliderGeometry =>
  SIZES[size as SizeValue] ?? SIZES.md;

export const labelScaleFor = (size: string | undefined): SliderLabelScale =>
  LABEL_SCALE[size ?? ''] ?? LABEL_DEFAULT;
