/**
 * The numbers `PasswordStrength` is drawn from, in design pixels at 16px.
 *
 * Read by both renderers: the web writes them through `rem`, so they follow the
 * browser's text size, and native uses them as they are. No MUI and no
 * react-native here.
 */

/** The box around the meter. */
export const CONTAINER = {
  /** The paper gradient, from the top left corner to the bottom right one. */
  gradientDeg: 135,
  gradientFromAlpha: 0.8,
  gradientToAlpha: 0.6,
  borderAlpha: 0.18,
} as const;

/** The `linear` bar. */
export const BAR = { height: 8, radius: 4, trackAlpha: 0.1, fillEndAlpha: 0.8 } as const;

/** The `circular` dial: the ring is what the centre leaves uncovered. */
export const DIAL = {
  size: 80,
  centre: 64,
  trackAlpha: 0.1,
  shadowOffset: 4,
  shadowBlur: 12,
  /** The shadow's ink is `strength / 200`, so a full dial casts half of it. */
  shadowStrengthDivisor: 200,
} as const;

/** The `steps` variant. */
export const STEPS = {
  count: 5,
  height: 6,
  radius: 3,
  idleAlpha: 0.2,
  shadowOffset: 2,
  shadowBlur: 8,
  shadowAlpha: 0.3,
} as const;

/** The pill that names the band. */
export const PILL = { backgroundAlpha: 0.1, borderAlpha: 0.3, fontWeight: 600 } as const;

/** A line of the checklist. */
export const REQUIREMENT = { iconSize: 16, metAlpha: 0.08, unmetAlpha: 0.04 } as const;

export const MOTION = {
  /** Every change of colour or size, and the checklist's entrance. */
  changeMs: 300,
  /** How far to the left a checklist line starts. */
  slideFrom: -10,
  /** The pill's pulse: one full breath, and the opacity at its middle. */
  pulseMs: 2000,
  pulseOpacity: 0.7,
} as const;

export type StrengthTone = 'error' | 'warning' | 'info' | 'success';

/** The palette entry a strength is painted with. */
export const strengthTone = (strength: number): StrengthTone => {
  if (strength <= 20) return 'error';
  if (strength <= 40) return 'warning';
  if (strength <= 60) return 'info';
  return 'success';
};

/** The bar's shade of its tone: `good` is the lighter green, so it differs from `strong`. */
export const strengthBarShade = (strength: number): 'main' | 'light' =>
  strength > 60 && strength <= 80 ? 'light' : 'main';

/** The icon in the pill, by its name in `src/icons`. */
export const strengthGlyph = (strength: number): 'Warning' | 'Security' | 'CheckCircle' => {
  if (strength <= 40) return 'Warning';
  if (strength <= 80) return 'Security';
  return 'CheckCircle';
};

export type StepState = 'completed' | 'active' | 'idle';

/** What each of the five steps shows: every step before the last one reached is completed, and at 100 that one too. */
export const stepStates = (strength: number): StepState[] => {
  const active = strength >= 100 ? STEPS.count : Math.ceil((strength / 100) * STEPS.count) - 1;
  return Array.from({ length: STEPS.count }, (_, index) => {
    if (index < active) return 'completed';
    return index === active ? 'active' : 'idle';
  });
};
