import { alpha } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { COMMAND_GLASS, COMMAND_GLOW, COMMAND_GRADIENT_ANGLE, COMMAND_INK_HAIRLINE_ALPHA, COMMAND_PULSE, COMMAND_SIZE } from './Command.metrics';
import type { CommandProps } from './Command.types';
import { brandPaint, isBrand } from '../../../tokens/brand-fill';
import { inkHeldOn } from '../../../tokens/brand-ramp';
import { absoluteAway } from '../../../tokens/hold-contrast';
import { absoluteInk } from '../../../tokens/ink';
import { accentFor, rem } from '../../../tokens/scales';

type CommandVariant = NonNullable<CommandProps['variant']>;
type CommandColor = NonNullable<CommandProps['color']>;
type CommandSize = NonNullable<CommandProps['size']>;

/** The paper's width and type for a size, both design px read through the type scale. */
export const commandSizeStyles = (theme: Theme, size: CommandSize) => {
  const { widthPx, fontPx } = COMMAND_SIZE[size] || COMMAND_SIZE.md;
  return { width: rem(theme, widthPx), fontSize: rem(theme, fontPx) };
};

const emphasisStyles = (
  theme: Theme,
  color: CommandColor,
  glow: boolean,
  pulse: boolean,
): CSSObject => ({
  ...(glow && {
    boxShadow: `0 0 ${rem(theme, COMMAND_GLOW.blurRadius)} ${alpha(accentFor(theme, color).main, COMMAND_GLOW.alpha)}`,
  }),
  ...(pulse && {
    animation: `pulse ${COMMAND_PULSE.durationMs / 1000}s infinite`,
    '@keyframes pulse': {
      '0%': { boxShadow: `0 0 0 0 ${alpha(accentFor(theme, color).main, COMMAND_PULSE.alpha)}` },
      [`${COMMAND_PULSE.fadeAt * 100}%`]: { boxShadow: `0 0 0 ${rem(theme, COMMAND_PULSE.spread)} ${alpha(accentFor(theme, color).main, 0)}` },
      '100%': { boxShadow: `0 0 0 0 ${alpha(accentFor(theme, color).main, 0)}` },
    },
  }),
});

/** The gradient's two stops, and the ink every word and icon on them is written in. */
const gradientPaint = (theme: Theme, color: CommandColor): { stops: [string, string]; ink: string } => {
  const accent = accentFor(theme, color);
  if (isBrand(color)) {
    const { fill, ink, hover } = brandPaint(theme, accent);
    return { stops: [fill, hover], ink };
  }
  const stops: [string, string] = [accent.main, accent.hover ?? accent.dark];
  return { stops, ink: inkHeldOn(theme, accent.contrastText, stops, absoluteInk(theme)) };
};

/** The ink the parts take from the surface, or `undefined` where they stand on the theme's own paper. */
export const commandInk = (theme: Theme, variant: CommandVariant, color: CommandColor): string | undefined =>
  variant === 'gradient' ? gradientPaint(theme, color).ink : undefined;

/** A hairline on the gradient. */
export const commandHairline = (ink: string): string => alpha(ink, COMMAND_INK_HAIRLINE_ALPHA);

/** The wash of a row: the brand's on the paper; on a gradient the absolute away from the ink, which only adds to what the words read. */
export const commandRowWash = (theme: Theme, ink?: string): CSSObject => {
  const wash = ink ? absoluteAway(ink, absoluteInk(theme)) : theme.palette.primary.main;
  return {
    '&:hover': { backgroundColor: alpha(wash, 0.08) },
    '&.Mui-selected': {
      backgroundColor: alpha(wash, 0.12),
      '&:hover': { backgroundColor: alpha(wash, 0.16) },
    },
  };
};

const surfaceStyles = (
  theme: Theme,
  variant: CommandVariant,
  color: CommandColor,
): CSSObject => {
  switch (variant) {
    case 'glass':
      return {
        backgroundColor: alpha(theme.palette.background.paper, COMMAND_GLASS.fillAlpha),
        backdropFilter: `blur(${rem(theme, COMMAND_GLASS.blurPx)})`,
        border: `1px solid ${alpha(accentFor(theme, color).main, COMMAND_GLASS.borderAlpha)}`,
      };
    case 'gradient':
      return {
        background: `linear-gradient(${COMMAND_GRADIENT_ANGLE}deg, ${gradientPaint(theme, color).stops.join(', ')})`,
        color: gradientPaint(theme, color).ink,
      };
    case 'elevated':
      return { boxShadow: theme.shadows[8] };
    case 'minimal':
      return { border: 'none', boxShadow: 'none' };
    default:
      return {};
  }
};

/**
 * Every variant shares the same transition and the same optional glow/pulse; only
 * the surface — background, border, shadow — differs.
 */
export const commandPaperStyles = (
  theme: Theme,
  { variant, color, glow, pulse }: {
    variant: CommandVariant;
    color: CommandColor;
    glow: boolean;
    pulse: boolean;
  },
): CSSObject => ({
  transition: theme.transitions.create(['all'], {
    duration: theme.transitions.duration.standard,
  }),
  ...emphasisStyles(theme, color, glow, pulse),
  ...surfaceStyles(theme, variant, color),
});
