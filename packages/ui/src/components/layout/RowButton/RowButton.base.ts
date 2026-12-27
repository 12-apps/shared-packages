import type { BoxPosition } from '../Box/Box.base';
import type { BoxPropsWithoutHostRoles } from '../Box/Box.host-roles';

/**
 * THE CONTRACT BOTH `RowButton` RENDERERS HONOUR.
 *
 * No MUI and no react-native here: this file ships in both declaration outputs.
 */
/**
 * A row lays its words out in flex: the grid, the container and its overrides
 * are a `Box`'s. Its keyboard ring is its own unless it names one
 * (`focusRing`, Box's). A height cap and `sticky` are the list's, not a row's;
 * a soft ground, the `on-sunken` edge and `transition` are a `Box`'s.
 */
type RowButtonLayoutProps = Omit<BoxPropsWithoutHostRoles, 'scroll' | 'columns' | 'rows' | 'autoRows' | 'container' | 'below' | 'androidElevation' | 'maxHeight' | 'position'>;

export interface RowButtonBaseProps extends RowButtonLayoutProps {
  /** What the press does: open the row's detail. */
  onClick: () => void;
  /**
   * The button's accessible name, when it must say more than the row shows
   * ("Open Kitchen printer"). Unset, the row is named by its content, as any
   * button is: every word inside it, in order. A row with neither has no name
   * (a development warning says so).
   */
  'aria-label'?: string;
  disabled?: boolean;
  position?: Exclude<BoxPosition, 'sticky'>;
  /**
   * This row is the one shown beside the list (the open message, the chosen
   * template): `aria-current` on the web, the selected state on native. Not a
   * toggle, which is `pressed`. The look of it is the caller's (`bg`,
   * `borderColor`).
   */
  current?: boolean;
  /**
   * Makes the row a toggle: `true` on, `false` off (`aria-pressed` on both
   * renderers); unset, a plain button. The look of "on" is the caller's (an
   * `outline` ring, a `bg`): the row says only what it is.
   */
  pressed?: boolean;
  /**
   * Keeps the caller's look in every state: no hover wash (no pressed wash on
   * native), and no row ring or corner of its own under the keyboard focus, so
   * a card keeps its radius and ground. Give it a `focusRing` (Box's) to show
   * the keyboard where it is; a `plain` row without one shows the browser's.
   */
  plain?: boolean;
}
