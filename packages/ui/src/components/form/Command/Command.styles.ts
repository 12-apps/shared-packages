import { alpha } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { COMMAND_GLASS, COMMAND_GLOW, COMMAND_GRADIENT_ANGLE, COMMAND_PULSE, COMMAND_SIZE } from './Command.metrics';
import type { CommandProps } from './Command.types';
import { controlPaint } from '../../../tokens/brand-fill';
import { inkHeldOn } from '../../../tokens/brand-ramp';
import { rowWashes } from '../../../tokens/drawn-in';
import { absoluteAway } from '../../../tokens/hold-contrast';
import { absoluteInk } from '../../../tokens/ink';
import { accentFor, rem } from '../../../tokens/scales';
import { DIALOG_ELEVATION, PLAIN_PAPER, raisedEdge } from '../../../utils/raised-paper';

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
  const { fill, ink, hover } = controlPaint(theme, color, accent, () => {
    const stops = { fill: accent.main, hover: accent.hover ?? accent.dark };
    return { ...stops, ink: inkHeldOn(theme, accent.contrastText, Object.values(stops), absoluteInk(theme)) };
  });
  return { stops: [fill, hover], ink };
};

/** The ink the parts take from the surface, or `undefined` where they stand on the theme's own paper. */
export const commandInk = (theme: Theme, variant: CommandVariant, color: CommandColor): string | undefined =>
  variant === 'gradient' ? gradientPaint(theme, color).ink : undefined;

/** The wash of a row: the brand's on the paper, and on a gradient the absolute away from the ink, which only adds to what the words read. */
export const commandRowWash = (theme: Theme, ink?: string): CSSObject => {
  const { hover, selected, selectedHover } = rowWashes(ink ? absoluteAway(ink, absoluteInk(theme)) : theme.palette.primary.main);
  return {
    '&:hover': { backgroundColor: hover },
    '&.Mui-selected': { backgroundColor: selected, '&:hover': { backgroundColor: selectedHover } },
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
  ...PLAIN_PAPER,
  // A gradient palette never had the wash.
  ...(variant === 'gradient' ? {} : raisedEdge(theme, DIALOG_ELEVATION)),
  transition: theme.transitions.create(['all'], {
    duration: theme.transitions.duration.standard,
  }),
  ...emphasisStyles(theme, color, glow, pulse),
  ...surfaceStyles(theme, variant, color),
});
