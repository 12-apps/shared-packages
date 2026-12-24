import { alpha, keyframes } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import type { CardBorderRadius, CardVariant } from './Card.base';
import { cardGradient, type CardGradient } from './Card.gradient';
import {
  CARD_BORDER_WIDTH,
  CARD_ELEVATION,
  CARD_GLASS,
  CARD_GLOW,
  CARD_GRADIENT,
  CARD_INTERACTIVE_LIFT,
  CARD_NEUMORPHIC,
  CARD_PULSE,
  CARD_RADIUS_FULL,
  CARD_RADIUS_UNITS,
  CARD_SECTION_ALPHA,
  neumorphicShadows,
} from './Card.metrics';
import { tintOf } from '../../../tokens/declared-role';
import { neutralTones, shadowInk, sheen } from '../../../tokens/ink';
import { rem, rems } from '../../../tokens/relative';
import type { UiShadow } from '../../../tokens/shadow';

type BorderRadius = CardBorderRadius;

// Define pulse animation. The 15px spread and the 2s period are the shared
// metrics, so the native ring grows by exactly as much for exactly as long.
const pulseAnimation = (theme: Theme) => keyframes`
  0% {
    box-shadow: 0 0 0 0 currentColor;
    opacity: 1;
  }
  70% {
    box-shadow: 0 0 0 ${rem(theme, CARD_PULSE.spread)} currentColor;
    opacity: 0;
  }
  100% {
    box-shadow: 0 0 0 0 currentColor;
    opacity: 0;
  }
`;

/**
 * A shared-metrics shadow as CSS, every length through the type scale: the text
 * `shadowCss` writes (a bare `0`, no zero spread) with rem in place of px.
 */
const shadowRem = (theme: Theme, shadow: UiShadow): string => {
  const spread = shadow.spreadDistance === 0 ? [] : [shadow.spreadDistance];
  return `${rems(theme, shadow.offsetX, shadow.offsetY, shadow.blurRadius, ...spread)} ${shadow.color}`;
};

const borderRadiusFor = (theme: Theme, radius: BorderRadius): string => {
  if (radius === 'full') return CARD_RADIUS_FULL;
  const units = CARD_RADIUS_UNITS[radius] ?? CARD_RADIUS_UNITS.md;
  // `none` is a bare 0 rather than `spacing(0)`, as this has always written it.
  return units === 0 ? '0' : theme.spacing(units);
};

const pulseSurface = (theme: Theme): CSSObject => ({
  position: 'relative',
  overflow: 'visible',
  '&::after': {
    content: '""',
    position: 'absolute',
    top: '0',
    left: '0',
    right: '0',
    bottom: '0',
    borderRadius: 'inherit',
    backgroundColor: theme.palette.primary.main,
    opacity: CARD_PULSE.alpha,
    animation: `${pulseAnimation(theme)} ${CARD_PULSE.durationMs / 1000}s infinite`,
    pointerEvents: 'none',
    zIndex: CARD_PULSE.zIndex,
  },
});

const neumorphicShadow = (theme: Theme, lifted: boolean): string => {
  const { dark, light } = CARD_NEUMORPHIC.alpha;
  const [near, far] =
    theme.palette.mode === 'dark'
      ? [
          shadowInk(theme, dark.near),
          sheen(theme, dark.far),
        ]
      : [
          alpha(neutralTones(theme).subtle, lifted ? light.near.lifted : light.near.rest),
          sheen(theme, lifted ? light.far.lifted : light.far.rest),
        ];

  return neumorphicShadows(lifted, near, far).map((shadow) => shadowRem(theme, shadow)).join(', ');
};

const sectionBackground = (theme: Theme, lifted: boolean): string => {
  const wash = CARD_SECTION_ALPHA[theme.palette.mode === 'dark' ? 'dark' : 'light'];
  return shadowInk(theme, lifted ? wash.lifted : wash.rest);
};

const glowShadow = (theme: Theme, lifted: boolean): string => {
  const { blurRadius, alpha: opacity } = lifted ? CARD_GLOW.lifted : CARD_GLOW.rest;
  return `${rems(theme, 0, 0, blurRadius)} ${alpha(theme.palette.primary.main, opacity)}`;
};

interface Surface {
  surface: CSSObject;
  hover: CSSObject;
}

/**
 * Each variant contributes a resting surface and whatever it changes on hover.
 * Only `interactive` cards actually move on hover, so the hover half of every
 * variant reads back its resting value when `interactive` is off.
 */
const VARIANT_SURFACES: Record<CardVariant, (theme: Theme, lifted: boolean) => Surface> = {
  elevated: (_theme, lifted) => ({
    surface: { elevation: CARD_ELEVATION.rest } as CSSObject,
    hover: { elevation: lifted ? CARD_ELEVATION.lifted : CARD_ELEVATION.rest } as CSSObject,
  }),
  outlined: (theme, lifted) => ({
    surface: {
      border: `${CARD_BORDER_WIDTH}px solid ${theme.palette.divider}`,
      boxShadow: 'none',
    },
    hover: { borderColor: lifted ? theme.palette.primary.main : theme.palette.divider },
  }),
  glass: (theme, lifted) => ({
    surface: {
      backgroundColor: alpha(theme.palette.background.paper, CARD_GLASS.backgroundAlpha.rest),
      backdropFilter: `blur(${rem(theme, CARD_GLASS.blurPx)})`,
      border: `${CARD_BORDER_WIDTH}px solid ${alpha(theme.palette.primary.main, CARD_GLASS.borderAlpha.rest)}`,
      boxShadow: `${rems(theme, 0, CARD_GLASS.shadow.offsetY, CARD_GLASS.shadow.blurRadius)} ${shadowInk(theme, CARD_GLASS.shadow.alpha)}`,
    },
    hover: {
      backgroundColor: alpha(
        theme.palette.background.paper,
        lifted ? CARD_GLASS.backgroundAlpha.lifted : CARD_GLASS.backgroundAlpha.rest,
      ),
      border: `${CARD_BORDER_WIDTH}px solid ${alpha(theme.palette.primary.main, CARD_GLASS.borderAlpha.lifted)}`,
    },
  }),
  gradient: (theme, lifted) => {
    const { ink, rest, hover } = webGradient(theme, lifted);
    return {
      surface: {
        background: gradientCss(rest),
        color: ink,
        boxShadow: `${rems(theme, 0, CARD_GRADIENT.shadow.offsetY, CARD_GRADIENT.shadow.blurRadius)} ${alpha(tintOf(theme.palette.primary), CARD_GRADIENT.shadow.alpha)}`,
      },
      hover: { background: gradientCss(hover) },
    };
  },
  neumorphic: (theme, lifted) => ({
    surface: {
      backgroundColor:
        theme.palette.mode === 'dark' ? neutralTones(theme).raised : neutralTones(theme).surface,
      boxShadow: neumorphicShadow(theme, false),
      border: 'none',
    },
    hover: { boxShadow: neumorphicShadow(theme, lifted) },
  }),
  section: (theme, lifted) => ({
    surface: {
      backgroundColor: sectionBackground(theme, false),
      border: 'none',
      boxShadow: 'none',
    },
    hover: { backgroundColor: sectionBackground(theme, lifted) },
  }),
};

/** The primary-to-secondary gradient of this theme, and the grounds it puts behind what the Card holds. */
export const webGradient = (theme: Theme, interactive: boolean): CardGradient =>
  cardGradient(theme, [theme.palette.primary, theme.palette.secondary], interactive);

const gradientCss = (stops: readonly string[]): string => `linear-gradient(${CARD_GRADIENT.angleDeg}deg, ${stops.join(', ')})`;

// An unrecognised variant gets the shared base only — no interactive, glow or
// pulse decoration, as before.
const variantSurface = (
  theme: Theme,
  variant: CardVariant,
  interactive: boolean,
): Surface | null => VARIANT_SURFACES[variant]?.(theme, interactive) ?? null;

/** The colours a see-through variant (`glass`, `section`) washes over what is behind the Card, at rest and lifted; nothing for one with a paper. */
export const cardWashes = (theme: Theme, variant: CardVariant, interactive: boolean): string[] | undefined => {
  if (variant !== 'glass' && variant !== 'section') return undefined;
  const { surface, hover } = VARIANT_SURFACES[variant](theme, interactive);
  return [...new Set([String(surface.backgroundColor), String(hover.backgroundColor)])];
};

interface CardStyleArgs {
  variant: CardVariant;
  interactive: boolean;
  glow: boolean;
  pulse: boolean;
  borderRadius: BorderRadius;
}

export const cardStyles = (
  theme: Theme,
  { variant, interactive, glow, pulse, borderRadius }: CardStyleArgs,
): CSSObject => {
  const base: CSSObject = {
    borderRadius: borderRadiusFor(theme, borderRadius),
    transition: theme.transitions.create(
      ['box-shadow', 'transform', 'border-color', 'background-color'],
      { duration: theme.transitions.duration.standard },
    ),
  };

  const chosen = variantSurface(theme, variant, interactive);
  if (!chosen) return base;

  return {
    ...base,
    ...(interactive && { cursor: 'pointer', '&:active': { transform: 'translateY(0)' } }),
    ...(glow && { boxShadow: glowShadow(theme, false) }),
    ...(pulse && pulseSurface(theme)),
    ...chosen.surface,
    '&:hover': {
      ...(interactive && { transform: `translateY(${rem(theme, -CARD_INTERACTIVE_LIFT)})` }),
      ...(glow && { boxShadow: glowShadow(theme, true) }),
      ...chosen.hover,
    },
  };
};
