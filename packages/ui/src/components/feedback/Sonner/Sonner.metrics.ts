import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';

/** Numbers both renderers read, in px unless the name says otherwise. */
export const SONNER = {
  /** The toast's width where there is room for sides; a phone gives it the screen less its margins. */
  minWidth: 356,
  maxWidth: 400,
  paddingUnits: 2,
  /** Between the icon, the words and the close button. */
  gapUnits: 1.5,
  radiusUnits: 1.5,
  borderWidth: 1,
  icon: 20,
  spinner: 16,
} as const;

export const SONNER_TEXT = {
  titleWeight: 500,
  importantWeight: 600,
  /** Under the title, when a description follows. */
  titleGapUnits: 0.5,
  descriptionSize: 14,
} as const;

export const SONNER_ACTIONS = {
  marginTopUnits: 1.5,
  gapUnits: 1,
  fontSize: 12,
  paddingVerticalUnits: 0.5,
  paddingHorizontalUnits: 1.5,
} as const;

export const SONNER_GLASS = {
  paperAlpha: 0.1,
  borderAlpha: 0.2,
  blur: 20,
  shadow: { offsetY: 8, blur: 32, alpha: 0.1 },
} as const;

export const SONNER_MINIMAL = { barWidth: 4 } as const;

/** The "+N more" line. */
export const SONNER_MORE = { paddingUnits: 1, marginBottomUnits: 0.5, fontSize: 12 } as const;

/**
 * What the web gets from MUI without saying it: elevation 4, and the line
 * height and outline of its small `Button`. Only the native half reads these.
 */
export const SONNER_MUI = {
  shadow: ELEVATION_SHADOWS[4],
  buttonShadow: ELEVATION_SHADOWS[2],
  buttonLineHeight: 1.75,
  buttonOutlineAlpha: 0.5,
  buttonRadius: 4,
} as const;
