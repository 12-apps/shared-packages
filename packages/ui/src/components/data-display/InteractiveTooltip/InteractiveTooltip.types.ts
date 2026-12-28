import type { TooltipProps as MuiTooltipProps } from '@mui/material/Tooltip/index.js';

import type { InteractiveTooltipBaseProps } from './InteractiveTooltip.base';

export interface InteractiveTooltipProps
  extends Omit<MuiTooltipProps, 'variant' | 'title' | keyof InteractiveTooltipBaseProps>,
    InteractiveTooltipBaseProps {
  /**
   * Custom class name for the tooltip wrapper
   */
  className?: string;
}
