import type { ReactNode } from 'react';

import type { SizeValue } from '../../../tokens/vocabulary';

/**
 * THE `AnimatedIcon` CONTRACT BOTH RENDERERS HONOUR: the motions, the sizes,
 * the surface treatments and their defaults. No MUI and no react-native here:
 * this file ships in both declaration outputs.
 */
export type AnimationVariant =
  | 'none'
  | 'rotate'
  | 'pulse'
  | 'translate'
  | 'bounce'
  | 'shake'
  | 'flip'
  | 'spin'
  | 'fadeInOut'
  | 'heartbeat'
  | 'wobble'
  | 'morph'
  | 'swing'
  | 'float'
  | 'jello'
  | 'neonFlicker'
  | 'breathe';

export type AnimationSize = SizeValue;

export type ShadowStyle = 'soft' | 'hard' | 'elevated' | 'none';

export interface AnimatedIconBaseProps {
  /** Icon element to animate - can be any React node (MUI icon, SVG, etc.) */
  children: ReactNode;

  /** Animation variant to apply */
  variant?: AnimationVariant;

  /** Size of the animated icon container */
  size?: AnimationSize;

  /** Custom color override for the icon */
  color?: string;

  /** Animation duration in seconds */
  duration?: number;

  /** Animation delay in seconds */
  delay?: number;

  /** Whether the animation should loop infinitely */
  loop?: boolean;

  /** Enable glow effect around the icon */
  glow?: boolean;

  /** Enable glass morphism effect */
  glass?: boolean;

  /** Glow color (only used when glow is true) */
  glowColor?: string;

  /** Enable metallic appearance with gradient and highlights */
  metallic?: boolean;

  /** Enable gradient background effect */
  gradient?: boolean;

  /** Shadow style for the icon container */
  shadow?: ShadowStyle;

  /** Enable ripple effect overlay */
  ripple?: boolean;

  /** Enable neon glow effect with text shadows */
  neon?: boolean;

  /** Enable animated holographic rainbow effect */
  holographic?: boolean;

  /** Accessibility label */
  'aria-label'?: string;

  /** Tab index for keyboard navigation */
  tabIndex?: number;

  /** Test ID for the animated icon container */
  dataTestId?: string;
}

/** What each renderer fills in when the caller leaves a prop out. */
export const ANIMATED_ICON_DEFAULTS = {
  variant: 'none',
  size: 'md',
  duration: 2,
  delay: 0,
  loop: true,
  glow: false,
  glass: false,
  metallic: false,
  gradient: false,
  shadow: 'none',
  ripple: false,
  neon: false,
  holographic: false,
} as const satisfies Partial<AnimatedIconBaseProps>;

/**
 * The second animation a surface treatment runs beside the chosen one. On the
 * web each writes the whole `animation` shorthand, so when several are on, the
 * last one written (holographic, then neon, gradient, metallic) is the one
 * that runs.
 */
export type SurfaceMotion = 'float' | 'neonFlicker' | 'breathe' | 'breatheSlow';

export function surfaceMotion(
  flags: Pick<AnimatedIconBaseProps, 'metallic' | 'gradient' | 'neon' | 'holographic'>,
): SurfaceMotion | null {
  if (flags.holographic) return 'float';
  if (flags.neon) return 'neonFlicker';
  if (flags.gradient) return 'breathe';
  return flags.metallic ? 'breatheSlow' : null;
}
