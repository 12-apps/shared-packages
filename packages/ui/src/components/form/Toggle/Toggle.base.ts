import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';
import type * as React from 'react';

/**
 * The props both renderers of `Toggle` declare themselves. What the web takes
 * from MUI's `ToggleButton` (`value`, `selected`, `fullWidth`, `disabled`) the
 * native types state beside this.
 */
export interface ToggleBaseProps {
  /**
   * The variant of the toggle
   */
  variant?: 'default' | 'outline' | 'soft';

  /**
   * The color theme of the toggle
   */
  color?: ColorValue;

  /**
   * The size of the toggle
   */
  size?: SizeValue;

  /**
   * Icon for the toggle
   */
  icon?: React.ReactNode;

  /**
   * Whether the toggle should have a glow effect
   */
  glow?: boolean;

  /**
   * Whether the toggle should have glass morphism effect
   */
  glass?: boolean;

  /**
   * Whether the toggle should have gradient effects
   */
  gradient?: boolean;

  /**
   * Whether the toggle is in loading state
   */
  loading?: boolean;

  /**
   * Whether to show ripple effect
   */
  ripple?: boolean;

  /**
   * Whether the toggle should have pulse animation
   */
  pulse?: boolean;

  /**
   * Test ID for the toggle button (applied via data-testid)
   */
  dataTestId?: string;
}
