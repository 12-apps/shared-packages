import type { SizeValue } from '../../../tokens/vocabulary';

/** The looks both builds draw. */
export type TooltipVariant = 'default' | 'dark' | 'light';

export interface TooltipBaseProps {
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
}
