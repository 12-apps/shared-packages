import { alpha } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { COMMAND_GLASS, COMMAND_GLOW, COMMAND_GRADIENT_ANGLE, COMMAND_PULSE, COMMAND_SIZE } from './Command.metrics';
import type { CommandProps } from './Command.types';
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
        background: `linear-gradient(${COMMAND_GRADIENT_ANGLE}deg, ${accentFor(theme, color).main}, ${accentFor(theme, color).dark})`,
        color: accentFor(theme, color).contrastText,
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
