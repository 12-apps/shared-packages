import type * as React from 'react';

import type { TooltipBaseProps, TooltipVariant } from './Tooltip.base';

export type { TooltipBaseProps, TooltipVariant } from './Tooltip.base';

export interface TooltipProps extends TooltipBaseProps {
  /** What the bubble says. An empty one adds nothing to the child. */
  title: React.ReactNode;
  /** The one element the hint belongs to. */
  children: React.ReactElement;
  variant?: TooltipVariant;
  'data-testid'?: string;
}
