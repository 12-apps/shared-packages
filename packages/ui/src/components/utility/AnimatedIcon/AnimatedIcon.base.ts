import type { ReactNode } from 'react';

import { blend } from '../../../tokens/color';
import { resolveContrast } from '../../../tokens/contrast.core';
import { declaredPair, tintOf } from '../../../tokens/declared-role';
import { DARK_TEXT_PRIMARY, inkOver } from '../../../tokens/ink-over';
import { neutralTones, type GreyTheme } from '../../../tokens/neutral-tones';
import type { HeldStops } from '../../../tokens/pair';
import { stopsOf, type SolidShades, type SolidTheme } from '../../../tokens/palette-role';
import { askedOn, inkOnRoleFill, type RoleFill } from '../../../tokens/role-fill';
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

/** The metallic surface's greys, in the order its gradient paints them. */
export function metallicGreys(theme: GreyTheme): readonly string[] {
  const tones = neutralTones(theme);
  return [tones.track, tones.muted, tones.subtle, tones.emphasis, tones.subtle];
}

/** The part of either renderer's theme the glyph's default colour reads. */
export type GlyphTheme = GreyTheme & SolidTheme & { palette: { primary: SolidShades; secondary: SolidShades } };

/** The gradient face: the primary and the secondary as typed, each in the shade that holds under the one ink of both. */
export const gradientFace = (theme: GlyphTheme): HeldStops => {
  const { primary, secondary } = theme.palette;
  return stopsOf(theme, [tintOf(primary), tintOf(secondary)], declaredPair(primary).contrastText);
};

/** The primary of an icon with no face of its own, on a Box a role fills: the mark that holds there. */
export const primaryOn = (theme: GlyphTheme, fill: RoleFill | null | undefined): string => {
  const { primary } = theme.palette;
  return fill ? inkOnRoleFill(theme, fill, primary.main, tintOf(primary), askedOn(theme).nonText) : primary.main;
};

/**
 * A see-through face painted BEHIND the glyph: its stops, and the opacity they
 * are laid at. Native draws the holographic gradient so, at half opacity; the
 * web clips that gradient to the glyph itself, and paints none.
 */
export interface Wash {
  stops: readonly string[];
  opacity: number;
}

/**
 * THE NATIVE GLYPH'S COLOUR WHEN THE CALLER GIVES NONE (the web keeps the
 * primary on every face, as it always has). The primary, except on the
 * surfaces that paint themselves in a colour the primary does not read on
 * (it measured 1.01:1 on the gradient): the gradient (primary to secondary)
 * takes the one ink of {@link gradientFace}, the metallic greys the ink that
 * reads on all of them. The gradient is painted over the metallic, so it wins.
 * A wash over all of that (the native holographic face, 2.40:1 under the
 * primary) takes the ink that reads on each of its stops as it shows over what
 * lies under it, keeping the ink below where that one still reads. Under a
 * plain face that is the paper: native paints an opaque paper disc there (under
 * the glass wash too, which over paper stays paper), so the ground the ink is
 * picked for is the one drawn, whatever the screen puts behind the icon.
 * Only the glyph: the glow and the ripple keep the primary.
 */
export function defaultGlyphColor(flags: Pick<AnimatedIconBaseProps, 'gradient' | 'metallic'>, theme: GlyphTheme, wash?: Wash): string {
  const { primary, background } = theme.palette;
  const { text } = resolveContrast(theme.contrast);
  const { ink, fills: under } = flags.gradient
    ? gradientFace(theme)
    : flags.metallic
      ? { ink: inkOver(metallicGreys(theme), DARK_TEXT_PRIMARY, text), fills: metallicGreys(theme) }
      : { ink: primary.main, fills: [background.paper] };
  if (!wash) return ink;
  return inkOver(wash.stops.flatMap((stop) => under.map((fill) => blend(fill, stop, wash.opacity))), ink, text);
}
