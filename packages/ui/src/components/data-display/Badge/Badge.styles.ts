import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import {
  bounceAnimation,
  fadeInScaleAnimation,
  glowPulseAnimation,
  pulseAnimation,
  shimmerAnimation } from './Badge.animations';
import {
  BADGE_BORDER_WIDTH,
  BADGE_CONTENT_GAP,
  BADGE_FONT_WEIGHT,
  BADGE_LETTER_SPACING_EM,
  BADGE_SIZES,
  BADGE_TRANSITION_EASING,
  BADGE_TRANSITION_MS,
  BOUNCE,
  FADE_IN_SCALE,
  GLOW,
  HOVER_SCALE,
  PULSE,
  SHIMMER,
  badgeAnchor,
} from './Badge.metrics';
import type { BadgeSizeMetrics } from './Badge.metrics';
import { type BadgeColours, badgeColours, stopsOf } from './Badge.paint';
import { sheenOf, underSheen } from './Badge.sheen';
import { badgeFill, badgeVariantStyles } from './Badge.variants';
import type { BadgeSize, BadgeVariant } from './Badge.types';
import type { ChipLook, ChipRole } from '../Chip/Chip.paint';
import { resolveContrast } from '../../../tokens/contrast.core';
import { rem, rems } from '../../../tokens/relative';
import { roleGradient, roleHalo } from '../../../tokens/role-paint';
import { accentFor } from '../../../tokens/scales';
import { glowBrightness } from '../../form/Button/Button.hover';

export type BadgeSizeStyles = ReturnType<typeof getSizeStyles>;

/** The role a badge of `color` is painted from: `danger` is MUI's `error`, and a `neutral` one takes the theme's grey. */
const roleOf = (theme: Theme, color: string): ChipRole =>
  color === 'neutral' ? accentFor(theme, 'neutral') : ((theme.palette as unknown as Record<string, ChipRole | undefined>)[color === 'danger' ? 'error' : color] ?? theme.palette.primary);

// Read from the shared metrics, not restated: the native `Badge` reads the
// same table, so the two renderers cannot disagree on a chip. The table is
// design px; the web draws every length through the type scale here.
export const getSizeStyles = (theme: Theme, size: BadgeSize) => {
  /** The step itself: its `fontSize`/`iconSize` are design px, drawn through `rem(theme, …)`. */
  const step: BadgeSizeMetrics = BADGE_SIZES[size] || BADGE_SIZES.md;
  return {
    minWidth: rem(theme, step.minWidth),
    height: rem(theme, step.height),
    /** Half the height: the pill's end caps. */
    pillRadius: rem(theme, step.height / 2),
    step,
    padding: rems(theme, 0, step.paddingHorizontal),
    dotSize: rem(theme, step.dotSize),
  };
};

export const getAnchorOrigin = (position: string) =>
  badgeAnchor((position || 'top-right') as Parameters<typeof badgeAnchor>[0]);

// Exactly one variant applies, so a lookup replaces ten mutually exclusive
// spreads inside the style object.
// The glow effect needs the badge colour as bare RGB components for a CSS
// variable, and the palette hands them over as hex or rgb().
const rgbValuesOf = (color: string): string => {
  if (color.startsWith('#')) {
    const hex = color.slice(1);
    const [r, g, b] = [0, 2, 4].map((offset) => parseInt(hex.slice(offset, offset + 2), 16));
    return `${r}, ${g}, ${b}`;
  }

  const match = color.match(/\d+/g);
  if (match) return `${match[0]}, ${match[1]}, ${match[2]}`;
  return '255, 255, 255';
};

/** The glow's brightness, held for the words as a Button's is, at the number the theme declares; under a shimmer, at the sheen's peak too. */
const glowFilter = (theme: Theme, colours: BadgeColours, shimmer?: boolean): string => {
  const fills = [...stopsOf(colours), ...(shimmer ? underSheen(colours, sheenOf(theme, colours)) : [])];
  return `brightness(${glowBrightness(GLOW.brightness, colours.words, fills, fills, resolveContrast(theme.contrast).text)})`;
};

// Glow and pulse combine into a third, distinct treatment rather than stacking.
const badgeLightingStyles = ({
  glow,
  pulse,
  shimmer,
  colours,
  role,
  theme }: {
  glow?: boolean;
  pulse?: boolean;
  shimmer?: boolean;
  colours: BadgeColours;
  role: ChipRole;
  theme: Theme;
}): CSSObject => ({
      ...(glow && { filter: glowFilter(theme, colours, shimmer) }),

      // Glow effect
      ...(glow &&
        !pulse && {
          boxShadow: `0 0 ${rems(theme, GLOW.blur, GLOW.spread)} ${roleHalo(role, GLOW.alpha)}`,
          '&:hover': {
            boxShadow: `0 0 ${rems(theme, GLOW.hoverBlur, GLOW.hoverSpread)} ${roleHalo(role, GLOW.hoverAlpha)}` } }),

      // Pulse animation
      ...(pulse &&
        !glow && {
          animation: `${pulseAnimation} ${PULSE.durationMs / 1000}s ease-in-out infinite` }),

      // Both glow and pulse
      ...(glow &&
        pulse && {
          animation: `${glowPulseAnimation(theme)} ${PULSE.durationMs / 1000}s ease-in-out infinite, ${pulseAnimation} ${PULSE.durationMs / 1000}s ease-in-out infinite`,
        }),

});

const badgeAnimationStyles = ({
  animate,
  bounce,
  shimmer,
  colours,
  theme }: {
  animate?: boolean;
  bounce?: boolean;
  shimmer?: boolean;
  colours: BadgeColours;
  theme: Theme;
}): CSSObject => ({
      ...(animate &&
        !bounce && {
          animation: `${fadeInScaleAnimation} ${FADE_IN_SCALE.durationMs / 1000}s cubic-bezier(0.68, -0.55, 0.265, 1.55)` }),

      // Bounce animation
      ...(bounce && {
        animation: `${bounceAnimation(theme)} ${BOUNCE.durationMs / 1000}s ease-in-out` }),

      // Shimmer effect
      ...(shimmer && {
        background: badgeFill(colours),
        backgroundSize: shimmer ? `${rem(theme, 1000)} 100%` : 'auto',
        position: 'relative',
        overflow: 'hidden',
        // The sheen runs over the fill and under the words, which keep their own colour all the way.
        isolation: 'isolate',
        '&::after': {
          content: '""',
          position: 'absolute',
          zIndex: -1,
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          background: roleGradient(90, 'transparent', sheenOf(theme, colours), 'transparent'),
          animation: `${shimmerAnimation(theme)} ${SHIMMER.durationMs / 1000}s infinite` } }) });

// The badge chip's own styling, lifted out so the styled() callback just
// forwards its props.
export interface BadgeLook {
  variant?: BadgeVariant;
  size?: BadgeSize;
  color?: string;
  glow?: boolean;
  pulse?: boolean;
  animate?: boolean;
  shimmer?: boolean;
  bounce?: boolean;
  hasIcon?: boolean;
}

export const badgeStyles = (theme: Theme, {
  variant,
  size = 'md',
  color = 'primary',
  glow,
  pulse,
  animate,
  shimmer,
  bounce,
  hasIcon }: BadgeLook): CSSObject => {
  const role = roleOf(theme, color);
  const colours = badgeColours(theme, variant, color as ChipLook['color'], accentFor(theme, 'neutral'));
  const sizeStyles = getSizeStyles(theme, size);

  return {
    '--glow-color': rgbValuesOf(role.main),
    '& .MuiBadge-badge': {
      transition: `all ${BADGE_TRANSITION_MS / 1000}s ${BADGE_TRANSITION_EASING}`,
      fontWeight: BADGE_FONT_WEIGHT,
      border: `${rem(theme, BADGE_BORDER_WIDTH)} solid ${theme.palette.background.paper}`,
      letterSpacing: `${BADGE_LETTER_SPACING_EM}em`,
      textTransform:
        variant === 'gradient' || variant === 'glass' ? 'uppercase' : 'none',
      willChange: 'transform, opacity',
      backfaceVisibility: 'hidden',

      // Outline variant

      // Destructive variant

      // Warning variant

      // Adjust padding when icon is present
      ...badgeVariantStyles(theme, colours, sizeStyles, variant),
      ...(hasIcon && {
        paddingLeft: sizeStyles.padding.split(' ')[1],
        display: 'inline-flex',
        alignItems: 'center',
        gap: rem(theme, BADGE_CONTENT_GAP),
      }),

      // Animation on mount
      ...badgeAnimationStyles({
        animate,
        bounce,
        shimmer,
        colours,
        theme }),
      ...badgeLightingStyles({ glow, pulse, shimmer, colours, role, theme }),

      '&:not(.MuiBadge-dot):hover': {
        // Its own property: `transform` carries the offset MUI anchors the badge with, and writing it moves the badge.
        scale: String(HOVER_SCALE),
        zIndex: 1 } } };
}
