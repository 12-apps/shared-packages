import { alpha } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import {
  bounceAnimation,
  fadeInScaleAnimation,
  glowPulseAnimation,
  pulseAnimation,
  shimmerAnimation } from './Badge.animations';
import { badgeGradient } from './Badge.gradient';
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
import { badgeVariantStyles } from './Badge.variants';
import type { BadgeSize, BadgeVariant } from './Badge.types';
import { themeContrast } from '../../../tokens/contrast';
import { type DeclaredRole, tintOf } from '../../../tokens/declared-role';
import { edgeOnSurfaces } from '../../../tokens/hold-contrast';
import { absoluteInk, sheen } from '../../../tokens/ink';
import { solidRole } from '../../../tokens/palette-role';
import { rem, rems } from '../../../tokens/relative';
import type { Ground } from '../../../tokens/surface-theme';
import { accentFor } from '../../../tokens/scales';

export type BadgePalette = {
  main: string;
  light?: string;
  dark?: string;
  contrastText?: string;
  hover?: string;
  declared?: DeclaredRole;
};
export type BadgeSizeStyles = ReturnType<typeof getSizeStyles>;

const getColorFromTheme = (theme: Theme, color: string) => {
  const colorMap: Record<string, ReturnType<typeof theme.palette.augmentColor>> = {
    primary: theme.palette.primary,
    secondary: theme.palette.secondary,
    success: theme.palette.success,
    warning: theme.palette.warning,
    info: theme.palette.info,
    // `danger`, the house word the prop actually takes. Keyed on MUI's `error`
    // it matched nothing and fell through to the default.
    danger: theme.palette.error,
    neutral: accentFor(theme, 'neutral') };

  return colorMap[color] || theme.palette.primary;
};

/** The variants that paint one role, whatever `color` says. */
const OWN_ROLE = { destructive: 'error', success: 'success', warning: 'warning' } as const;

/** The ground of what a filled badge holds; null where it paints a wash or an outline. */
export const badgeGround = (theme: Theme, variant: string, color: string): Ground | null => {
  const own = OWN_ROLE[variant as keyof typeof OWN_ROLE];
  if (own) return { fills: [theme.palette[own].main], typed: [tintOf(theme.palette[own])] };
  if (!/^(default|count|gradient)$/.test(variant)) return null;
  const role = getColorFromTheme(theme, color);
  const { main, hover } = solidRole(theme, role);
  const ends = variant === 'gradient' ? [hover] : [];
  return { fills: [main, ...ends], typed: [tintOf(role), ...ends] };
};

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

// Glow and pulse combine into a third, distinct treatment rather than stacking.
const badgeLightingStyles = ({
  glow,
  pulse,
  colorPalette,
  theme }: {
  glow?: boolean;
  pulse?: boolean;
  colorPalette: BadgePalette;
  theme: Theme;
}): CSSObject => ({
      // Glow effect
      ...(glow &&
        !pulse && {
          boxShadow: `0 0 ${rems(theme, GLOW.blur, GLOW.spread)} ${alpha(colorPalette.main, GLOW.alpha)}`,
          filter: `brightness(${GLOW.brightness})`,
          '&:hover': {
            boxShadow: `0 0 ${rems(theme, GLOW.hoverBlur, GLOW.hoverSpread)} ${alpha(colorPalette.main, GLOW.hoverAlpha)}` } }),

      // Pulse animation
      ...(pulse &&
        !glow && {
          animation: `${pulseAnimation} ${PULSE.durationMs / 1000}s ease-in-out infinite` }),

      // Both glow and pulse
      ...(glow &&
        pulse && {
          animation: `${glowPulseAnimation(theme)} ${PULSE.durationMs / 1000}s ease-in-out infinite, ${pulseAnimation} ${PULSE.durationMs / 1000}s ease-in-out infinite`,
          filter: `brightness(${GLOW.brightness})`,
        }),

});

const badgeAnimationStyles = ({
  animate,
  bounce,
  shimmer,
  glow: _glow,
  pulse: _pulse,
  customVariant,
  colorPalette,
  theme }: {
  animate?: boolean;
  bounce?: boolean;
  shimmer?: boolean;
  glow?: boolean;
  pulse?: boolean;
  customVariant?: BadgeVariant;
  colorPalette: BadgePalette;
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
        background:
          customVariant === 'gradient'
            ? badgeGradient(theme, colorPalette).run
            : colorPalette.main,
        backgroundSize: shimmer ? `${rem(theme, 1000)} 100%` : 'auto',
        position: 'relative',
        overflow: 'hidden',
        '&::after': {
          content: '""',
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          background: `linear-gradient(
            90deg,
            transparent,
            ${sheen(theme, SHIMMER.alpha)},
            transparent
          )`,
          animation: `${shimmerAnimation(theme)} ${SHIMMER.durationMs / 1000}s infinite` } }) });

// The badge chip's own styling, lifted out so the styled() callback just
// forwards its props.
interface BadgeStyleArgs {
  theme: Theme;
  customVariant?: BadgeVariant;
  customSize?: BadgeSize;
  customColor?: string;
  glow?: boolean;
  pulse?: boolean;
  animate?: boolean;
  shimmer?: boolean;
  bounce?: boolean;
  hasIcon?: boolean;
}

/**
 * What a bubble that paints a palette fill writes in: the ink that reads on it, for its
 * own content and a plain `Text` inside it. Never the children the badge hangs on.
 */
const onFillStyles = (theme: Theme, variant: BadgeVariant | undefined, accent: BadgePalette): CSSObject => {
  const { error, success, warning } = theme.palette;
  const fills: Record<string, BadgePalette> = { default: accent, count: accent, gradient: accent, destructive: error, success, warning };
  const role = fills[variant ?? ''];
  if (!role?.contrastText) return {};
  const { contrastText: ink } = solidRole(theme, { ...role, contrastText: role.contrastText });
  return { color: ink, '& [data-page-ink]': { color: 'inherit' } };
};

/** The ring that cuts the chip out of what it sits on: the paper, held at `nonText` on grounds that are not the page. */
const ring = (theme: Theme): string => {
  const { paper } = theme.palette.background;
  return theme.heldOn ? edgeOnSurfaces(paper, theme.heldOn, absoluteInk(theme), themeContrast(theme).nonText) : paper;
};

export const badgeStyles = ({
  theme,
  customVariant,
  customSize = 'md',
  customColor = 'primary',
  glow,
  pulse,
  animate,
  shimmer,
  bounce,
  hasIcon }: BadgeStyleArgs): CSSObject => {
  const typed = getColorFromTheme(theme, customColor);
  const colorPalette = /^(default|count|gradient)$/.test(customVariant ?? '') ? solidRole(theme, typed) : typed;
  const sizeStyles = getSizeStyles(theme, customSize);

  return {
    '--glow-color': rgbValuesOf(colorPalette.main),
    '& .MuiBadge-badge': {
      transition: `all ${BADGE_TRANSITION_MS / 1000}s ${BADGE_TRANSITION_EASING}`,
      fontWeight: BADGE_FONT_WEIGHT,
      border: `${rem(theme, BADGE_BORDER_WIDTH)} solid ${ring(theme)}`,
      letterSpacing: `${BADGE_LETTER_SPACING_EM}em`,
      textTransform:
        customVariant === 'gradient' || customVariant === 'glass' ? 'uppercase' : 'none',
      willChange: 'transform, opacity',
      backfaceVisibility: 'hidden',

      // Outline variant

      // Destructive variant

      // Warning variant

      // Adjust padding when icon is present
      ...badgeVariantStyles(theme, colorPalette, sizeStyles, customVariant),
      ...onFillStyles(theme, customVariant, colorPalette),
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
        glow,
        pulse,
        customVariant,
        colorPalette,
        theme }),
      ...badgeLightingStyles({ glow, pulse, colorPalette, theme }),

      '&:not(.MuiBadge-dot):hover': {
        transform: `scale(${HOVER_SCALE})`,
        zIndex: 1 } } };
}
