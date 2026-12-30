import type { TooltipBaseProps, TooltipVariant } from './Tooltip.base';
import type { TooltipProps as MuiTooltipProps } from '@mui/material/Tooltip/index.js';

export interface TooltipProps extends Omit<MuiTooltipProps, 'variant' | 'open' | 'onOpen' | 'onClose' | 'describeChild'>, TooltipBaseProps {
  /**
   * The variant of the tooltip
   */
  variant?: TooltipVariant | 'glass';

  /**
   * Whether the tooltip should have a glow effect
   */
  glow?: boolean;

  /**
   * Whether the tooltip should have a pulse animation
   */
  pulse?: boolean;
}
