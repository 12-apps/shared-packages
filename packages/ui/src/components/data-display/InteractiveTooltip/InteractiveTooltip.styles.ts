import { alpha, keyframes } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { BORDER_ALPHA, GLOW, PULSE, SHADOWS } from './InteractiveTooltip.metrics';
import type { InteractiveTooltipVariant } from './InteractiveTooltip.base';
import { absoluteInk, neutralTones, shadowInk, sheen } from '../../../tokens/ink';
import { rem, rems, sxRem } from '../../../tokens/relative';
import { TOOLTIP_MAX_WIDTH, tooltipSize } from '../Tooltip/Tooltip.metrics';
import { pageInksInBubble } from '../../form/Button/Button.on-ground';

const pulseAnimation = keyframes`
  0% {
    transform: scale(1);
    opacity: 1;
  }
  ${PULSE.peakAt * 100}% {
    transform: scale(${PULSE.scale});
    opacity: ${PULSE.opacity};
  }
  100% {
    transform: scale(1);
    opacity: 1;
  }
`;

export const getSizeStyles = (
  size?: string,
): { fontSize: (theme: Theme) => string; padding: (theme: Theme) => string } => {
  const { fontSize, paddingY, paddingX } = tooltipSize(size);
  return { fontSize: sxRem(fontSize), padding: (theme) => rems(theme, paddingY, paddingX) };
};

const dropped = (theme: Theme, variant: InteractiveTooltipVariant): string => {
  const { y, blur, alpha: share } = SHADOWS[variant];
  return `${rems(theme, 0, y, blur)} ${shadowInk(theme, share)}`;
};

export const variantStyles = (theme: Theme, variant?: string): CSSObject => {
  switch (variant) {
    case 'default':
      return {
        backgroundColor: neutralTones(theme).inverseSurface,
        color: absoluteInk(theme).white,
        ...pageInksInBubble(theme, neutralTones(theme).inverseSurface, absoluteInk(theme).white),
        boxShadow: dropped(theme, 'default'),
      };
    case 'dark':
      return {
        backgroundColor: absoluteInk(theme).black,
        color: absoluteInk(theme).white,
        ...pageInksInBubble(theme, absoluteInk(theme).black, absoluteInk(theme).white),
        boxShadow: dropped(theme, 'dark'),
        border: `1px solid ${sheen(theme, BORDER_ALPHA.dark)}`,
      };
    case 'light':
      return {
        backgroundColor: absoluteInk(theme).white,
        color: neutralTones(theme).inverseSurface,
        ...pageInksInBubble(theme, absoluteInk(theme).white, neutralTones(theme).inverseSurface),
        border: `1px solid ${alpha(neutralTones(theme).subtle, BORDER_ALPHA.light)}`,
        boxShadow: dropped(theme, 'light'),
      };
    case 'glass':
      return {
        backgroundColor: alpha(theme.palette.background.paper, 0.75),
        backdropFilter: `blur(${rem(theme, 24)}) saturate(180%)`,
        WebkitBackdropFilter: `blur(${rem(theme, 24)}) saturate(180%)`,
        border: `1px solid ${alpha(theme.palette.divider, BORDER_ALPHA.glass)}`,
        color: theme.palette.text.primary,
        boxShadow: dropped(theme, 'glass'),
      };
    default:
      return {};
  }
};

// glow and pulse are independent flags. The three combinations used to be spelled
// out one by one, but each is just the union of whichever flags are set.
export const emphasisStyles = (theme: Theme, glow?: boolean, pulse?: boolean): CSSObject => ({
  ...(glow && {
    boxShadow: `${rems(theme, 0, 0, GLOW.blur, GLOW.spread)} ${alpha(theme.palette.primary.main, GLOW.alpha)} !important`,
    filter: 'brightness(1.05)',
  }),
  ...(pulse && {
    animation: `${pulseAnimation} ${PULSE.durationMs / 1000}s infinite`,
  }),
});

/**
 * The tooltip's cap: 300 design px unless the caller says otherwise. `sx` has
 * always read a number of 1 or less as a fraction of the parent, and that stays so.
 */
export const tooltipCap =
  (maxWidth: number | undefined) =>
  (theme: Theme): string => {
    const cap = maxWidth ?? TOOLTIP_MAX_WIDTH;
    return cap <= 1 && cap !== 0 ? `${cap * 100}%` : rem(theme, cap);
  };

export const arrowColor = (theme: Theme, variant?: string): string => {
  switch (variant) {
    case 'light':
      return absoluteInk(theme).white;
    case 'glass':
      return alpha(theme.palette.background.paper, 0.75);
    case 'dark':
      return absoluteInk(theme).black;
    default:
      return neutralTones(theme).inverseSurface;
  }
};
