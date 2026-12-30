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

  /**
   * Holds the bubble open or shut. Given, the tooltip only asks: `onOpen` when
   * it would show the bubble (a hover or a focus on the web, a long press on a
   * device), `onClose` when it would hide it, and `open` decides. A trigger
   * that opens a panel holds its hint shut while the panel is open, so the
   * hover or focus that opened it does not leave the bubble over the panel.
   */
  open?: boolean;

  /** The bubble asks to show. */
  onOpen?: () => void;

  /** The bubble asks to hide. */
  onClose?: () => void;

  /**
   * On the web the title describes the child instead of naming it, so the
   * child keeps the name its own words give it. Changes nothing on native,
   * where the title is always the child's hint, read after its name.
   */
  describeChild?: boolean;
}
