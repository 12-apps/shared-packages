import { alpha, keyframes } from '@mui/material/styles/index.js';
import type { CSSObject, PaletteColor, Theme } from '@mui/material/styles/index.js';

import type { CardBorderRadius, CardVariant } from './Card.base';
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
import { inkAcross } from '../../../tokens/brand-ramp';
import { glassOf } from '../../../tokens/glass';
import { neutralTones, shadowInk, sheen } from '../../../tokens/ink';
import { fillAround } from '../../../tokens/page-around';
import { rem, rems } from '../../../tokens/relative';
import { roleBannerLine, roleHalo, roleMark } from '../../../tokens/role-paint';
import type { UiShadow } from '../../../tokens/shadow';
import { markHere } from '../../../tokens/words-on-fill';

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
    backgroundColor: markHere(theme, theme.palette.primary),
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
          glassOf({ color: neutralTones(theme).subtle, share: lifted ? light.near.lifted : light.near.rest }),
          sheen(theme, lifted ? light.far.lifted : light.far.rest),
        ];

  return neumorphicShadows(lifted, near, far).map((shadow) => shadowRem(theme, shadow)).join(', ');
};

const sectionBackground = (theme: Theme, lifted: boolean, [rest, raised]: readonly string[] = []): string => {
  if (fillAround(theme) && rest && raised) return lifted ? raised : rest;
  const wash = CARD_SECTION_ALPHA[theme.palette.mode === 'dark' ? 'dark' : 'light'];
  return shadowInk(theme, lifted ? wash.lifted : wash.rest);
};

const glowShadow = (theme: Theme, lifted: boolean): string => {
  const { blurRadius, alpha: opacity } = lifted ? CARD_GLOW.lifted : CARD_GLOW.rest;
  return `${rems(theme, 0, 0, blurRadius)} ${roleHalo(theme.palette.primary, opacity)}`;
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
const VARIANT_SURFACES: Record<CardVariant, (theme: Theme, lifted: boolean, section?: readonly string[]) => Surface> = {
  elevated: (_theme, lifted) => ({
    surface: { elevation: CARD_ELEVATION.rest } as CSSObject,
    hover: { elevation: lifted ? CARD_ELEVATION.lifted : CARD_ELEVATION.rest } as CSSObject,
  }),
  outlined: (theme, lifted) => ({
    surface: {
      border: `${CARD_BORDER_WIDTH}px solid ${theme.palette.divider}`,
      boxShadow: 'none',
    },
    hover: { borderColor: lifted ? roleMark(theme, theme.palette.primary) : theme.palette.divider },
  }),
  glass: (theme, lifted) => ({
    surface: {
      backgroundColor: glassOf({ color: theme.palette.background.paper, share: CARD_GLASS.backgroundAlpha.rest }),
      backdropFilter: `blur(${rem(theme, CARD_GLASS.blurPx)})`,
      border: `${CARD_BORDER_WIDTH}px solid ${roleBannerLine(theme.palette.primary, CARD_GLASS.borderAlpha.rest)}`,
      boxShadow: `${rems(theme, 0, CARD_GLASS.shadow.offsetY, CARD_GLASS.shadow.blurRadius)} ${shadowInk(theme, CARD_GLASS.shadow.alpha)}`,
    },
    hover: {
      backgroundColor: glassOf({
        color: theme.palette.background.paper,
        share: lifted ? CARD_GLASS.backgroundAlpha.lifted : CARD_GLASS.backgroundAlpha.rest,
      }),
      border: `${CARD_BORDER_WIDTH}px solid ${roleBannerLine(theme.palette.primary, CARD_GLASS.borderAlpha.lifted)}`,
    },
  }),
  gradient: (theme, lifted) => ({
    surface: {
      background: cardGradient(theme, false),
      color: inkAcross(theme.palette.primary, theme.palette.secondary),
      boxShadow: `${rems(theme, 0, CARD_GRADIENT.shadow.offsetY, CARD_GRADIENT.shadow.blurRadius)} ${alpha(theme.palette.primary.main, CARD_GRADIENT.shadow.alpha)}`,
    },
    hover: { background: cardGradient(theme, lifted) },
  }),
  neumorphic: (theme, lifted) => ({
    surface: {
      backgroundColor:
        theme.palette.mode === 'dark' ? neutralTones(theme).raised : neutralTones(theme).surface,
      boxShadow: neumorphicShadow(theme, false),
      border: 'none',
    },
    hover: { boxShadow: neumorphicShadow(theme, lifted) },
  }),
  section: (theme, lifted, washes) => ({
    surface: {
      backgroundColor: sectionBackground(theme, false, washes),
      border: 'none',
      boxShadow: 'none',
    },
    hover: { backgroundColor: sectionBackground(theme, lifted, washes) },
  }),
};

const cardGradient = (theme: Theme, lifted: boolean): string => {
  const ink = inkAcross(theme.palette.primary, theme.palette.secondary);
  // A stop's hover was chosen under its own ink: under the other stop's it stays at rest.
  const stopOf = ({ main, dark, hover = dark, contrastText, declared }: PaletteColor): string =>
    !lifted || (declared?.exact && contrastText !== ink) ? main : hover;
  return `linear-gradient(${CARD_GRADIENT.angleDeg}deg, ${stopOf(theme.palette.primary)}, ${stopOf(theme.palette.secondary)})`;
};

// An unrecognised variant gets the shared base only — no interactive, glow or
// pulse decoration, as before.
const variantSurface = (
  theme: Theme,
  variant: CardVariant,
  interactive: boolean,
  section?: readonly string[],
): Surface | null => VARIANT_SURFACES[variant]?.(theme, interactive, section) ?? null;

interface CardStyleArgs {
  variant: CardVariant;
  interactive: boolean;
  glow: boolean;
  pulse: boolean;
  borderRadius: BorderRadius;
  /** The ink of its words, under the variant's own. */
  ink?: string;
  /** A section's wash, at rest and lifted, where a fill lies around. */
  section?: readonly string[];
}

export const cardStyles = (
  theme: Theme,
  { variant, interactive, glow, pulse, borderRadius, ink, section }: CardStyleArgs,
): CSSObject => {
  const base: CSSObject = {
    ...(ink && { color: ink }),
    borderRadius: borderRadiusFor(theme, borderRadius),
    transition: theme.transitions.create(
      ['box-shadow', 'transform', 'border-color', 'background-color'],
      { duration: theme.transitions.duration.standard },
    ),
  };

  const chosen = variantSurface(theme, variant, interactive, section);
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
