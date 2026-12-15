import type { BoxBaseProps } from '../Box/Box.base';

/**
 * THE CONTRACT BOTH `RowButton` RENDERERS HONOUR.
 *
 * No MUI and no react-native here: this file ships in both declaration outputs.
 */
/**
 * A row lays its words out in flex: the grid, the container and its overrides
 * are a `Box`'s, and the row draws its own focus ring.
 */
type RowButtonLayoutProps = Omit<BoxBaseProps, 'scroll' | 'columns' | 'rows' | 'autoRows' | 'container' | 'below' | 'focusRing'>;

export interface RowButtonBaseProps extends RowButtonLayoutProps {
  /** What the press does: open the row's detail. */
  onClick: () => void;
  /** The button's accessible name ("Open Kitchen printer"): the row's words are what it shows, not what it says. */
  'aria-label': string;
  disabled?: boolean;
}
