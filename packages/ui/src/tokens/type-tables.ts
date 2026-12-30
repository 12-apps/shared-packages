import type { SizeValue } from './vocabulary';

/** One step of the body scale: `fontSize` in px, `lineHeight` as a ratio. */
export interface UiTypeStep {
  fontSize: number;
  lineHeight: number;
}

export type UiFontWeight = 'light' | 'normal' | 'medium' | 'semibold' | 'bold';

export interface UiHeadingStep extends UiTypeStep {
  /** In em, so it scales with the step. `undefined` is "normal". */
  letterSpacing?: number;
  normalWeight: number;
}

/** The body scale `Text` renders, in px. `Text.tsx`'s rem map is this, divided by 16. */
export const TYPE_SIZES: Record<SizeValue, UiTypeStep> = {
  xs: { fontSize: 12, lineHeight: 1.2 },
  sm: { fontSize: 14, lineHeight: 1.3 },
  md: { fontSize: 16, lineHeight: 1.5 },
  lg: { fontSize: 18, lineHeight: 1.4 },
  xl: { fontSize: 20, lineHeight: 1.3 },
};

export const FONT_WEIGHTS: Record<UiFontWeight, number> = {
  light: 300,
  normal: 400,
  medium: 500,
  semibold: 600,
  bold: 700,
};

export const WEB_FONT_FAMILY = '"Roboto", "Helvetica", "Arial", sans-serif';
export const WEB_MONOSPACE_FONT_FAMILY = 'Monaco, Menlo, "Ubuntu Mono", "Courier New", monospace';
