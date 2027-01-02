import type { ReactNode } from 'react';

import { GRADIENT_STOPS } from './AnimatedIcon.metrics';
import { inkOnFace, shownFace, type FaceWash } from '../../../tokens/face-ink';
import type { InkTheme } from '../../../tokens/ink-for';
import { DARK_TEXT_PRIMARY } from '../../../tokens/ink-over';
import { neutralTones, type GreyTheme } from '../../../tokens/neutral-tones';
import type { PaintedRole } from '../../../tokens/role-paint';
import type { SizeValue } from '../../../tokens/vocabulary';
import { markHere, statedMark } from '../../../tokens/words-on-fill';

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
  | 'ringing'
  | 'float'
  | 'jello'
  | 'neonFlicker'
  | 'breathe';

/** A step of the ring the icon is drawn in, or `content`: the motion alone (see {@link AnimatedIconBaseProps.size}). */
export type AnimationSize = SizeValue | 'content';

export type ShadowStyle = 'soft' | 'hard' | 'elevated' | 'none';

export interface AnimatedIconBaseProps {
  /** Icon element to animate - can be any React node (MUI icon, SVG, etc.) */
  children: ReactNode;

  /** Animation variant to apply */
  variant?: AnimationVariant;

  /**
   * Size of the animated icon container. `content` draws no container at all:
   * the motion alone, around whatever is inside, at the size, ink and pointer
   * it already has, such as a glyph over its words. It takes `variant`,
   * `duration`, `delay`, `loop` and `aria-label`, and no effect; it is an image
   * only when it is named, and it stands still, on both renderers, for a person
   * who asked for less motion.
   */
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
export interface GlyphTheme extends GreyTheme, InkTheme {
  palette: GreyTheme['palette'] & InkTheme['palette'] & {
    primary: PaintedRole & { contrastText: string };
    secondary: { main: string };
    background: { default: string; paper: string };
  };
}

/**
 * A see-through face painted BEHIND the glyph: its stops, and the opacity they
 * are laid at. Native draws the holographic gradient so, at half opacity; the
 * web clips that gradient to the glyph itself, and paints none.
 */
export type Wash = FaceWash;

/**
 * THE GLYPH'S COLOUR WHEN THE CALLER GIVES NONE, on the web and on native
 * (FUT-9015: the web kept the primary and its gradient glyph did not read). The primary, except on the
 * surfaces that paint themselves in a colour the primary does not read on
 * (it measured 1.01:1 on the gradient): the gradient (primary to secondary)
 * takes the ink that reads on both its ends, the metallic greys the ink that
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
  const { palette } = theme;
  const over = (face: readonly string[], incumbent: string): string => inkOnFace(face, incumbent, wash);
  if (flags.gradient) return over(GRADIENT_STOPS.map((role) => palette[role].main), palette.primary.contrastText);
  if (flags.metallic) return over(metallicGreys(theme), DARK_TEXT_PRIMARY);
  const mark = markHere(theme, palette.primary);
  return wash ? over([palette.background.paper], mark) : mark;
}

/** The opaque face drawn under the glyph, the top one where two are; nothing where the icon draws none. */
const faceOf = (flags: Pick<AnimatedIconBaseProps, 'gradient' | 'metallic'>, theme: GlyphTheme, wash?: Wash): readonly string[] | undefined => {
  if (flags.gradient) return GRADIENT_STOPS.map((role) => theme.palette[role].main);
  if (flags.metallic) return metallicGreys(theme);
  return wash && [theme.palette.background.paper];
};

/** The glyph's colour: the caller's `own`, held at the theme's `nonText` on the face drawn under it, else the default one. */
export function glyphColor(flags: Pick<AnimatedIconBaseProps, 'gradient' | 'metallic'>, theme: GlyphTheme, own?: string, wash?: Wash): string {
  if (!own) return defaultGlyphColor(flags, theme, wash);
  const face = faceOf(flags, theme, wash);
  return statedMark(theme, own, face && [shownFace(face, wash)]);
}
