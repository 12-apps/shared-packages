import type { AnimationSize, AnimationVariant, ShadowStyle, SurfaceMotion } from './AnimatedIcon.base';
import { ABSOLUTE_INK } from '../../../tokens/absolute-ink.core';
import { glassOf } from '../../../tokens/glass';
import type { UiShadow } from '../../../tokens/shadow';
import type { UiPalette } from '../../../tokens/theme';

/**
 * THE NUMBERS BOTH `AnimatedIcon` RENDERERS DRAW WITH. The web reads the
 * sizes; the keyframes are `AnimatedIcon.animations.ts` restated as tracks for
 * React Native, which has no `@keyframes`.
 */

/** Per size: the ring's edge and the glyph's edge (its font size, width and height), in design px. */
export const ANIMATED_ICON_SIZES: Record<Exclude<AnimationSize, 'content'>, { ring: number; glyph: number }> = {
  xs: { ring: 12, glyph: 10 },
  sm: { ring: 24, glyph: 20 },
  md: { ring: 32, glyph: 28 },
  lg: { ring: 48, glyph: 44 },
  xl: { ring: 64, glyph: 60 },
};

/** What a keyframe animation can move: transforms in px, degrees or factors; `radius` in % of the edge. */
export type TrackKey =
  | 'perspective'
  | 'translateX'
  | 'translateY'
  | 'rotate'
  | 'rotateY'
  | 'scale'
  | 'scaleX'
  | 'scaleY'
  | 'opacity'
  | 'radius';

/** One property's keyframes: the offsets (0 to 1) and the value at each. */
export interface Track {
  at: readonly number[];
  values: readonly number[];
}

export interface Keyframes {
  tracks: Partial<Record<TrackKey, Track>>;
  /** `ease-in-out` (per keyframe, as CSS eases) unless `linear`. */
  linear?: boolean;
  /** How many times the caller's duration one lap takes. */
  scale: number;
}

const HALF = [0, 0.5, 1] as const;
const TENTHS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1] as const;
const QUARTERS = [0, 0.25, 0.5, 0.75, 1] as const;
const WOBBLE_AT = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 1] as const;
const FLOAT_AT = [0, 0.33, 0.66, 1] as const;

export const ANIMATED_ICON_KEYFRAMES: Record<Exclude<AnimationVariant, 'none'>, Keyframes> = {
  rotate: { tracks: { rotate: { at: [0, 1], values: [0, 360] } }, linear: true, scale: 1 },
  pulse: { tracks: { scale: { at: HALF, values: [1, 1.1, 1] }, opacity: { at: HALF, values: [1, 0.8, 1] } }, scale: 1 },
  translate: { tracks: { translateY: { at: HALF, values: [0, -8, 0] } }, scale: 1 },
  bounce: {
    tracks: { translateY: { at: [0, 0.2, 0.4, 0.5, 0.6, 0.8, 1], values: [0, 0, -20, 0, -10, 0, 0] } },
    scale: 1,
  },
  shake: { tracks: { translateX: { at: TENTHS, values: [0, -4, 4, -4, 4, -4, 4, -4, 4, -4, 0] } }, scale: 1 },
  flip: {
    tracks: { perspective: { at: [0, 1], values: [400, 400] }, rotateY: { at: [0, 1], values: [0, 360] } },
    scale: 1,
  },
  spin: { tracks: { rotate: { at: HALF, values: [0, 180, 360] }, scale: { at: HALF, values: [1, 1.2, 1] } }, scale: 1 },
  fadeInOut: { tracks: { opacity: { at: HALF, values: [0.3, 1, 0.3] } }, scale: 1 },
  heartbeat: { tracks: { scale: { at: [0, 0.05, 0.1, 0.15, 0.2, 1], values: [1, 1.25, 1, 1.25, 1, 1] } }, scale: 1 },
  wobble: {
    tracks: {
      translateX: { at: WOBBLE_AT, values: [0, -10, 8, -6, 4, -2, 0] },
      rotate: { at: WOBBLE_AT, values: [0, -5, 3, -3, 2, -1, 0] },
    },
    scale: 1,
  },
  morph: {
    tracks: { radius: { at: QUARTERS, values: [50, 30, 20, 40, 50] }, scale: { at: QUARTERS, values: [1, 1.1, 0.95, 1.05, 1] } },
    scale: 1,
  },
  swing: { tracks: { rotate: { at: [0, 0.2, 0.4, 0.6, 0.8, 1], values: [0, 15, -10, 5, -5, 0] } }, scale: 1 },
  /** A bell: at rest for most of the lap, then four swings that die out. */
  ringing: { tracks: { rotate: { at: [0, 0.78, 0.82, 0.86, 0.9, 0.94, 1], values: [0, 0, -12, 12, -8, 8, 0] } }, scale: 1 },
  float: {
    tracks: { translateY: { at: FLOAT_AT, values: [0, -10, 5, 0] }, translateX: { at: FLOAT_AT, values: [0, -5, 5, 0] } },
    scale: 2,
  },
  jello: {
    tracks: { scaleX: { at: QUARTERS, values: [1, 0.9, 1.1, 0.95, 1] }, scaleY: { at: QUARTERS, values: [1, 1.1, 0.9, 1.05, 1] } },
    scale: 1,
  },
  neonFlicker: { tracks: { opacity: { at: TENTHS, values: [1, 0.8, 1, 0.9, 1, 0.95, 0.85, 1, 0.9, 1, 1] } }, scale: 2 },
  breathe: { tracks: { scale: { at: HALF, values: [1, 1.05, 1] } }, scale: 1.5 },
};

/** The second animation of a surface treatment: which keyframes, over how long (s), always looping. */
export const SURFACE_MOTIONS: Record<SurfaceMotion, { keyframes: Exclude<AnimationVariant, 'none'>; seconds: number }> = {
  float: { keyframes: 'float', seconds: 6 },
  neonFlicker: { keyframes: 'neonFlicker', seconds: 3 },
  breathe: { keyframes: 'breathe', seconds: 3 },
  breatheSlow: { keyframes: 'breathe', seconds: 4 },
};

export const MS_PER_SECOND = 1000;

const shadow = (offsetX: number, offsetY: number, blurRadius: number, opacity: number): UiShadow => ({
  offsetX,
  offsetY,
  blurRadius,
  spreadDistance: 0,
  color: glassOf({ color: ABSOLUTE_INK.black, share: opacity }),
});

export const ANIMATED_ICON_SHADOWS: Record<Exclude<ShadowStyle, 'none'>, readonly UiShadow[]> = {
  soft: [shadow(0, 4, 20, 0.15)],
  hard: [shadow(4, 4, 0, 0.25)],
  elevated: [shadow(0, 10, 40, 0.2), shadow(0, 2, 10, 0.1)],
};

/** The glow: a halo of `glowColor` this far outside the ring, pulsing over 1.2 durations. */
export const GLOW = {
  outset: 8,
  haloOpacity: 0.3,
  /** Where the radial halo has faded out, as a fraction of its radius. */
  haloEnd: 0.7,
  durationScale: 1.2,
  /** `glowPulse`'s widest ring of blur, at rest and at the middle of a lap. */
  blur: 15,
  peakBlur: 30,
} as const;

/** The ripple: a ring this wide, growing from 0.8 to 2 times the icon and fading, over 1.5 durations. */
export const RIPPLE = { width: 2, from: 0.8, to: 2, durationScale: 1.5 } as const;

/** The glass: a paper wash and a divider border, at these opacities. */
export const GLASS = {
  washFrom: 0.2,
  washTo: 0.1,
  borderWidth: 1,
  borderOpacity: 0.2,
  angle: 135,
  span: 1,
  shadows: [shadow(0, 8, 32, 0.1)],
} as const;

/** The metallic surface: its angle, how many times the box its gradient is drawn on, and its drop shadow. */
export const METALLIC = { angle: 145, span: 2, shadows: [shadow(0, 4, 8, 0.2)] } as const;
export const GRADIENT = { angle: 135, span: 2 } as const;
/** The holographic halo: its angle, span, how far it reaches past the ring, and its opacity. */
export const HOLOGRAPHIC = { angle: 45, span: 4, outset: 2, opacity: 0.5 } as const;

/**
 * The holographic face's five stops, by `UiPalette` role, spread evenly
 * (`spreadEvenly`): the ONE list both renderers draw. The web reads `danger`
 * from MUI's `error`, the slot the theme bridge fills it from.
 */
export const HOLOGRAPHIC_STOPS = ['primary', 'secondary', 'danger', 'warning', 'primary'] as const satisfies readonly (keyof UiPalette)[];

/** A role the holographic face draws. */
export type HolographicRole = (typeof HOLOGRAPHIC_STOPS)[number];

/**
 * The gradient face's two stops, by `UiPalette` role, from its start to its
 * end: the ONE list the native surface, the native glyph's default ink and the
 * web's gradient rule all read, each mapping a role to its `.main`.
 */
export const GRADIENT_STOPS = ['primary', 'secondary'] as const satisfies readonly (keyof UiPalette)[];

/** A role the gradient face draws. */
export type GradientRole = (typeof GRADIENT_STOPS)[number];

/** Each gradient stop with its offset, the stops spread evenly from 0 to 1 (five land on `FIFTHS`). */
export const spreadEvenly = <T>(stops: readonly T[]): Array<[stop: T, offset: number]> =>
  stops.map((stop, index) => [stop, index / (stops.length - 1)]);

/** Offsets of the five-stop metallic gradient. */
export const FIFTHS = [0, 0.25, 0.5, 0.75, 1] as const;
