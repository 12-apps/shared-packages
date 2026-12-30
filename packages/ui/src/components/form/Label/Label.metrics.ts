import type { LabelBaseProps, LabelWeight } from './Label.base';
import type { SizeValue } from '../../../tokens/vocabulary';

/**
 * THE NUMBERS BOTH `Label` RENDERERS READ. Font sizes and radii are px, line
 * heights ratios, and every `*Units` a count of `theme.spacing` units.
 */
export interface LabelStep {
  fontSize: number;
  lineHeight: number;
  /** Vertical, then horizontal, in spacing units. */
  paddingUnits: readonly [number, number];
}

export const LABEL_SIZES: Record<SizeValue, LabelStep> = {
  xs: { fontSize: 12, lineHeight: 1.2, paddingUnits: [0.25, 0.5] },
  sm: { fontSize: 14, lineHeight: 1.3, paddingUnits: [0.5, 0.75] },
  md: { fontSize: 16, lineHeight: 1.5, paddingUnits: [0.75, 1] },
  lg: { fontSize: 18, lineHeight: 1.6, paddingUnits: [1, 1.25] },
  xl: { fontSize: 20, lineHeight: 1.7, paddingUnits: [1.25, 1.5] },
};

export const LABEL_WEIGHTS: Record<LabelWeight, number> = {
  light: 300,
  regular: 400,
  medium: 500,
  semibold: 600,
  bold: 700,
};

/** Between the mark, the icon, the words and the spinner; also each mark's own margin and the corner radius. */
export const LABEL_GAP_UNITS = 0.5;

/** How much of its colour each surface keeps. */
export const LABEL_ALPHA = {
  filled: 0.1,
  filledHover: 0.15,
  outline: 0.5,
  outlinedHover: 0.05,
  glass: 0.1,
  glassHover: 0.15,
  glassBorder: 0.2,
  glow: 0.5,
} as const;

export const LABEL_GLOW_BLUR = 10;
/** The label fades to `lowOpacity` and back. Its inks are held at that point, so it is also the least the words are ever seen at. */
export const LABEL_PULSE = { durationMs: 2000, lowOpacity: 0.8 } as const;
export const LABEL_HELPER = { fontSize: 12, marginTopUnits: 0.5 } as const;

export const LABEL_DEFAULTS = {
  required: false,
  disabled: false,
  error: false,
  variant: 'default',
  size: 'md',
  color: 'neutral',
  glow: false,
  pulse: false,
  loading: false,
  asteriskPlacement: 'end',
  iconPosition: 'start',
  srOnly: false,
  weight: 'regular',
  transform: 'none',
  align: 'left',
  nowrap: false,
  truncate: false,
} as const satisfies Partial<LabelBaseProps>;
