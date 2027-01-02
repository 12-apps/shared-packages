import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import {
  bounceAnimation,
  breatheAnimation,
  fadeInOutAnimation,
  flipAnimation,
  floatAnimation,
  glowPulseAnimation,
  heartbeatAnimation,
  jelloAnimation,
  morphAnimation,
  neonFlickerAnimation,
  pulseAnimation,
  ringingAnimation,
  rippleAnimation,
  rotateAnimation,
  shakeAnimation,
  spinAnimation,
  swingAnimation,
  translateAnimation,
  wobbleAnimation,
} from './AnimatedIcon.animations';
import { glyphColor, metallicGreys } from './AnimatedIcon.base';
import { GRADIENT_STOPS, HOLOGRAPHIC_STOPS, spreadEvenly, type GradientRole, type HolographicRole } from './AnimatedIcon.metrics';
import type { AnimationVariant } from './AnimatedIcon.types';
import { glassOf } from '../../../tokens/glass';
import { shadowInk, sheen } from '../../../tokens/ink';
import { neonLight } from '../../../tokens/neon-light';
import { rem, rems } from '../../../tokens/relative';
import { roleGradient, roleHalo } from '../../../tokens/role-paint';
import { roundGlow } from '../../../tokens/round-glow';
import { markHere, statedMark } from '../../../tokens/words-on-fill';

/**
 * Every variant produces the same shorthand — keyframes, duration, easing,
 * iteration count, delay — so only the three things that actually differ are
 * tabulated. `scale` multiplies the caller's duration for the variants that
 * read as slower than the rest.
 */
const ANIMATIONS: Record<string, { keyframes: (theme: Theme) => string; easing: string; scale: number }> = {
  rotate: { keyframes: () => `${rotateAnimation}`, easing: 'linear', scale: 1 },
  pulse: { keyframes: () => `${pulseAnimation}`, easing: 'ease-in-out', scale: 1 },
  translate: { keyframes: (theme) => `${translateAnimation(theme)}`, easing: 'ease-in-out', scale: 1 },
  bounce: { keyframes: (theme) => `${bounceAnimation(theme)}`, easing: 'ease-in-out', scale: 1 },
  shake: { keyframes: (theme) => `${shakeAnimation(theme)}`, easing: 'ease-in-out', scale: 1 },
  flip: { keyframes: (theme) => `${flipAnimation(theme)}`, easing: 'ease-in-out', scale: 1 },
  spin: { keyframes: () => `${spinAnimation}`, easing: 'ease-in-out', scale: 1 },
  fadeInOut: { keyframes: () => `${fadeInOutAnimation}`, easing: 'ease-in-out', scale: 1 },
  heartbeat: { keyframes: () => `${heartbeatAnimation}`, easing: 'ease-in-out', scale: 1 },
  wobble: { keyframes: (theme) => `${wobbleAnimation(theme)}`, easing: 'ease-in-out', scale: 1 },
  morph: { keyframes: () => `${morphAnimation}`, easing: 'ease-in-out', scale: 1 },
  swing: { keyframes: () => `${swingAnimation}`, easing: 'ease-in-out', scale: 1 },
  ringing: { keyframes: () => `${ringingAnimation}`, easing: 'ease-in-out', scale: 1 },
  jello: { keyframes: () => `${jelloAnimation}`, easing: 'ease-in-out', scale: 1 },
  float: { keyframes: (theme) => `${floatAnimation(theme)}`, easing: 'ease-in-out', scale: 2 },
  neonFlicker: { keyframes: (theme) => `${neonFlickerAnimation(theme)}`, easing: 'ease-in-out', scale: 2 },
  breathe: { keyframes: () => `${breatheAnimation}`, easing: 'ease-in-out', scale: 1.5 },
};

export const animationFor = (
  theme: Theme,
  variant: AnimationVariant,
  duration: number,
  delay: number,
  loop: boolean,
) => {
  const spec = ANIMATIONS[variant];
  if (!spec) return 'none';

  const iterationCount = loop ? 'infinite' : '1';
  return `${spec.keyframes(theme)} ${duration * spec.scale}s ${spec.easing} ${iterationCount} ${delay > 0 ? `${delay}s` : '0s'}`;
};

const SHADOWS: Record<string, (theme: Theme) => string> = {
  soft: (theme) => `0 ${rems(theme, 4, 20)} ${shadowInk(theme, 0.15)}`,
  hard: (theme) => `${rems(theme, 4, 4)} 0px ${shadowInk(theme, 0.25)}`,
  elevated: (theme) =>
    `0 ${rems(theme, 10, 40)} ${shadowInk(theme, 0.2)}, 0 ${rems(theme, 2, 10)} ${shadowInk(theme, 0.1)}`,
};

export interface IconStyleFlags {
  $size: number;
  $fontSize: number;
  $animationVariant: AnimationVariant;
  $duration: number;
  $delay: number;
  $loop: boolean;
  $glow: boolean;
  $glass: boolean;
  $glowColor?: string;
  $customColor?: string;
  $metallic?: boolean;
  $gradient?: boolean;
  $shadow?: 'soft' | 'hard' | 'elevated' | 'none';
  $ripple?: boolean;
  $neon?: boolean;
  $holographic?: boolean;
}

/** MUI's name for each holographic role: its `error` is the library's `danger`. */
const MUI_ROLE = {
  primary: 'primary',
  secondary: 'secondary',
  danger: 'error',
  warning: 'warning',
} as const satisfies Record<HolographicRole | GradientRole, keyof Theme['palette']>;

/**
 * The holographic gradient from the one stop list both renderers draw, at
 * the offsets native lays them at. Its line breaks are the ones the gradient
 * was written with, so the CSS stays byte for byte the same.
 */
export const holographicGradient = (theme: Theme): string => {
  const stops = spreadEvenly(HOLOGRAPHIC_STOPS).map(([role, offset]) => `${theme.palette[MUI_ROLE[role]].main} ${100 * offset}%`);
  return `linear-gradient(45deg,\n      ${stops.join(',\n      ')})`;
};

/** The metallic gradient from `metallicGreys()`, the greys native paints too, at the offsets native lays them at; written with the same line breaks, so the CSS stays byte for byte the same. */
export const metallicGradient = (theme: Theme): string => {
  const stops = spreadEvenly(metallicGreys(theme)).map(([grey, offset]) => `${grey} ${100 * offset}%`);
  return `linear-gradient(145deg,\n      ${stops.join(',\n      ')})`;
};

/** The gradient face from the one gradient stop list both renderers draw; the same line breaks, so the CSS stays byte for byte the same. */
export const gradientGradient = (theme: Theme): string => {
  const stops = spreadEvenly(GRADIENT_STOPS).map(([role, offset]) => `${theme.palette[MUI_ROLE[role]].main} ${100 * offset}%`);
  return `linear-gradient(135deg,\n      ${stops.join(',\n      ')})`;
};

/**
 * The four surface treatments that paint the icon themselves — metallic,
 * gradient, neon and holographic — each run a second animation alongside the
 * chosen one, so they all need the base animation string.
 */
const effectStyles = (
  theme: Theme,
  flags: IconStyleFlags,
  animation: string,
  color: string,
): CSSObject => {
  const { $glass, $metallic, $gradient, $neon, $holographic } = flags;

  return {
    ...($glass && {
      background: roleGradient(135, glassOf({ color: theme.palette.background.paper, share: 0.2 }), glassOf({ color: theme.palette.background.paper, share: 0.1 })),
      backdropFilter: `blur(${rem(theme, 10)})`,
      border: `1px solid ${glassOf({ color: theme.palette.divider, share: 0.2 })}`,
      boxShadow: `inset 0 ${rems(theme, 1, 1)} ${sheen(theme, 0.3)}, 0 ${rems(theme, 8, 32)} ${shadowInk(theme, 0.1)}`,
    }),
    ...($metallic && {
      background: metallicGradient(theme),
      backgroundSize: '200% 200%',
      animation: `${animation}, ${breatheAnimation} 4s ease-in-out infinite`,
      boxShadow: `inset 0 ${rems(theme, 2, 4)} ${sheen(theme, 0.5)},
                inset 0 ${rems(theme, -2, 4)} ${shadowInk(theme, 0.3)},
                0 ${rems(theme, 4, 8)} ${shadowInk(theme, 0.2)}`,
    }),
    ...($gradient && {
      background: gradientGradient(theme),
      backgroundSize: '200% 200%',
      animation: `${animation}, ${breatheAnimation} 3s ease-in-out infinite`,
    }),
    ...($neon && {
      color,
      textShadow: `0 0 ${rem(theme, 10)} ${color}, 0 0 ${rem(theme, 20)} ${color}, 0 0 ${rem(theme, 30)} ${color}`,
      filter: neonLight(theme, color, [1.2, 1.2]),
      animation: `${animation}, ${neonFlickerAnimation(theme)} 3s ease-in-out infinite`,
    }),
    ...($holographic && {
      background: holographicGradient(theme),
      backgroundSize: '400% 400%',
      animation: `${animation}, ${floatAnimation(theme)} 6s ease-in-out infinite`,
      backgroundClip: 'text',
      WebkitBackgroundClip: 'text',
      WebkitTextFillColor: 'transparent',
      filter: `hue-rotate(0deg)`,
      '@keyframes hueRotate': {
        '0%': { filter: 'hue-rotate(0deg)' },
        '100%': { filter: 'hue-rotate(360deg)' },
      },
      '&::before': {
        content: '""',
        position: 'absolute' as const,
        inset: rem(theme, -2),
        borderRadius: '50%',
        background: 'inherit',
        filter: `blur(${rem(theme, 10)})`,
        opacity: 0.5,
        zIndex: -1,
      },
    }),
  };
};

/** The glyph's own ink: the caller's colour, else what reads on the face under it. */
const glyphInk = (theme: Theme, flags: IconStyleFlags): string =>
  glyphColor(flags.$holographic ? {} : { gradient: flags.$gradient, metallic: flags.$metallic }, theme, flags.$customColor);

export const iconSx = (theme: Theme, flags: IconStyleFlags): CSSObject => {
  const {
    $size, $fontSize, $animationVariant, $duration, $delay, $loop,
    $glow, $glowColor, $customColor, $shadow, $ripple, $neon,
  } = flags;

  // The glow, ripple and neon keep the primary; only the glyph takes the ink
  // that reads on the face under it (the primary measured 1.01:1 on the gradient).
  // The holographic face replaces that face with a gradient clipped to text, so
  // an svg glyph sits on the page itself and keeps the primary.
  const color = $customColor ? statedMark(theme, $customColor) : markHere(theme, theme.palette.primary);
  const glowColor = $glowColor || color;
  const animation = animationFor(theme, $animationVariant, $duration, $delay, $loop);

  // Both selectors size the same glyph — MUI icons render an MuiSvgIcon-root,
  // a bare child renders an svg.
  const glyphSize = {
    fontSize: rem(theme, $fontSize),
    width: rem(theme, $fontSize),
    height: rem(theme, $fontSize),
  };

  return {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: rem(theme, $size),
    height: rem(theme, $size),
    color: glyphInk(theme, flags),
    animation,
    position: 'relative' as const,
    cursor: 'default',
    borderRadius: '50%',
    transition: 'all 0.3s ease',
    boxShadow: SHADOWS[$shadow ?? 'none']?.(theme) ?? 'none',
    ...($glow && {
      '&::before': {
        content: '""',
        position: 'absolute' as const,
        inset: rem(theme, -8),
        borderRadius: '50%',
        background: roundGlow({ main: glowColor }, 0.3),
        animation: `${glowPulseAnimation(theme)} ${$duration * 1.2}s ease-in-out infinite`,
        zIndex: -1,
      },
      filter: `drop-shadow(0 0 ${rem(theme, 8)} ${roleHalo({ main: glowColor }, 0.5)})`,
    }),
    ...effectStyles(theme, flags, animation, color),
    ...($ripple && {
      '&::after': {
        content: '""',
        position: 'absolute' as const,
        inset: 0,
        borderRadius: '50%',
        border: `${rem(theme, 2)} solid ${color}`,
        animation: `${rippleAnimation} ${$duration * 1.5}s ease-out infinite`,
      },
    }),
    '& .MuiSvgIcon-root': glyphSize,
    '& svg': glyphSize,
    '&:hover': {
      transform: 'scale(1.05)',
      filter: $neon ? neonLight(theme, color, [1.4, 1.3]) : undefined,
    },
  };
};
