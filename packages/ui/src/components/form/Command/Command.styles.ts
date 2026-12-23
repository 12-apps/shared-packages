import { alpha, getOverlayAlpha } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { COMMAND_GLASS, COMMAND_GLOW, COMMAND_GRADIENT_ANGLE, COMMAND_PULSE, COMMAND_SIZE } from './Command.metrics';
import type { CommandProps } from './Command.types';
import { blend } from '../../../tokens/color';
import { themeContrast } from '../../../tokens/contrast';
import { holdContrast, inkOn, pageGrounds } from '../../../tokens/hold-contrast';
import { tintOf } from '../../../tokens/declared-role';
import { absoluteInk } from '../../../tokens/ink';
import { accentFor, rem } from '../../../tokens/scales';
import { filledGround } from '../Button/Button.on-ground';
import { oppositeAbsolute } from '../Button/Button.ripple';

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
    case 'gradient': {
      const { from, hover, ink, inks } = filledGround(theme, color, '.MuiDialog-paper', 'main');
      // The brand's wash brought a row nearer to its words; the opposite of their ink only adds contrast.
      const wash = (share: number): CSSObject => ({ backgroundColor: alpha(oppositeAbsolute(theme, ink, hover), share) });
      return {
        background: `linear-gradient(${COMMAND_GRADIENT_ANGLE}deg, ${from}, ${hover})`,
        ...inks,
        '&& .MuiListItemButton-root': { '&:hover': wash(0.08), '&.Mui-selected': { ...wash(0.12), '&:hover': wash(0.16) } },
      };
    }
    case 'elevated':
      return { boxShadow: theme.shadows[8] };
    case 'minimal':
      return { border: 'none', boxShadow: 'none' };
    default:
      return {};
  }
};

/** The glass paper as it is painted: over the page and the dialog's scrim, under MUI's white dialog overlay when dark, with and without a row's selected wash. */
const glassGrounds = (theme: Theme): string[] =>
  pageGrounds(theme)
    .map((page) => blend(blend(page, absoluteInk(theme).black, 0.5), theme.palette.background.paper, 0.1))
    .map((glass) => (theme.palette.mode === 'dark' ? blend(glass, absoluteInk(theme).white, Number(getOverlayAlpha(24))) : glass))
    .flatMap((glass) => [glass, blend(glass, tintOf(theme.palette.primary), 0.16)]);

/** The theme inside the paper: every neutral ink is the gradient's own, or is held on the glass. */
export const commandInkTheme = (theme: Theme, variant: CommandVariant, color: CommandColor): Theme => {
  if (variant !== 'glass' && variant !== 'gradient') return theme;
  const grounds = glassGrounds(theme);
  const ink = (own: string): string =>
    variant === 'gradient'
      ? filledGround(theme, color, '.MuiDialog-paper', 'main').ink
      : holdContrast(inkOn(own, grounds[0] ?? own), grounds, themeContrast(theme).text, absoluteInk(theme));
  const { text, action } = theme.palette;
  return {
    ...theme,
    palette: {
      ...theme.palette,
      text: { ...text, primary: ink(text.primary), secondary: ink(text.secondary) },
      action: { ...action, active: ink(action.active) },
    },
  };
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
