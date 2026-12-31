import { keyframes } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { BORDER_ALPHA, GLASS_PAPER, GLOW, PULSE, SHADOWS } from './InteractiveTooltip.metrics';
import type { InteractiveTooltipVariant } from './InteractiveTooltip.base';
import { type BubblePaint, bubblePaint, type BubbleRequest } from '../../../tokens/bubble';
import { shadowInk } from '../../../tokens/ink';
import { rem, rems, sxRem } from '../../../tokens/relative';
import { TOOLTIP_MAX_WIDTH, tooltipSize } from '../Tooltip/Tooltip.metrics';

const pulseAnimation = keyframes`
  0% {
    transform: scale(1);
  }
  ${PULSE.peakAt * 100}% {
    transform: scale(${PULSE.scale});
  }
  100% {
    transform: scale(1);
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

const GROUNDS: Record<InteractiveTooltipVariant, BubbleRequest> = {
  default: { ground: 'inverse' },
  dark: { ground: 'black', edge: BORDER_ALPHA.dark },
  light: { ground: 'white', edge: BORDER_ALPHA.light },
  glass: { ground: 'glass', paper: GLASS_PAPER, edge: BORDER_ALPHA.glass },
};

/** The bubble's colours, in the theme around its trigger. */
export const bubbleColors = (theme: Theme, variant: InteractiveTooltipVariant = 'default', glow = false): BubblePaint =>
  bubblePaint(theme, { ...GROUNDS[variant], glow: glow ? GLOW.alpha : undefined });

export const variantStyles = (theme: Theme, variant: InteractiveTooltipVariant = 'default', glow = false): CSSObject => {
  const paint = bubbleColors(theme, variant, glow);
  const blur = `blur(${rem(theme, 24)}) saturate(180%)`;
  return {
    backgroundColor: paint.ground,
    color: paint.ink,
    boxShadow: paint.glow ? `${rems(theme, 0, 0, GLOW.blur, GLOW.spread)} ${paint.glow}` : dropped(theme, variant),
    ...(paint.edge && { border: `1px solid ${paint.edge}` }),
    ...(variant === 'glass' && { backdropFilter: blur, WebkitBackdropFilter: blur }),
  };
};

export const pulseStyles = (pulse?: boolean): CSSObject => (pulse ? { animation: `${pulseAnimation} ${PULSE.durationMs / 1000}s infinite` } : {});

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
