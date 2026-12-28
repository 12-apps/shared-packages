import type { PopoverProps as MuiPopoverProps } from '@mui/material/Popover/index.js';

import type { HoverCardBaseProps } from './HoverCard.base';

export type { HoverCardAnimation, HoverCardPlacement } from './HoverCard.base';

export interface HoverCardProps
  extends Omit<MuiPopoverProps, 'variant' | 'open' | 'anchorEl' | keyof HoverCardBaseProps>,
    HoverCardBaseProps {
  /**
   * Delay before showing hover card (ms)
   */
  enterDelay?: number;

  /**
   * Delay before hiding hover card (ms)
   */
  exitDelay?: number;

  /**
   * Whether to enable touch/click interaction on mobile devices
   */
  touchEnabled?: boolean;
}
