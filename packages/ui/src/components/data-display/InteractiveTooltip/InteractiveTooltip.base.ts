import type * as React from 'react';

import type { SizeValue } from '../../../tokens/vocabulary';

export type InteractiveTooltipVariant = 'default' | 'dark' | 'light' | 'glass';

/** What both builds of the `InteractiveTooltip` take. */
export interface InteractiveTooltipBaseProps {
  /**
   * The variant of the tooltip
   */
  variant?: InteractiveTooltipVariant;

  /**
   * Whether the tooltip should have a glow effect
   */
  glow?: boolean;

  /**
   * Whether the tooltip should have a pulse animation
   */
  pulse?: boolean;

  /**
   * Size of the tooltip
   */
  size?: SizeValue;

  /**
   * Maximum width of the tooltip
   */
  maxWidth?: number;

  /**
   * Test ID for the tooltip (applied to tooltip content)
   */
  dataTestId?: string;

  /**
   * Content to display when hovering (not pinned)
   */
  hoverContent: React.ReactNode;

  /**
   * Content to display when pinned (clicked)
   */
  pinnedContent: React.ReactNode;

  /**
   * Whether the tooltip is clickable to pin
   * @default true
   */
  clickable?: boolean;

  /**
   * Callback when tooltip is pinned
   */
  onPin?: () => void;

  /**
   * Callback when tooltip is unpinned
   */
  onUnpin?: () => void;
}
