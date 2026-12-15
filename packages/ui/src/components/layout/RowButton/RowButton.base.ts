import type { BoxBaseProps } from '../Box/Box.base';

/**
 * THE CONTRACT BOTH `RowButton` RENDERERS HONOUR.
 *
 * No MUI and no react-native here: this file ships in both declaration outputs.
 */
export interface RowButtonBaseProps extends Omit<BoxBaseProps, 'scroll'> {
  /** What the press does: open the row's detail. */
  onClick: () => void;
  /** The button's accessible name ("Open Kitchen printer"): the row's words are what it shows, not what it says. */
  'aria-label': string;
  disabled?: boolean;
}
