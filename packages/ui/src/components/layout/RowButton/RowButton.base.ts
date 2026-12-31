import type { BoxOffset, BoxPosition } from '../Box/Box.base';
import type { BoxShadow } from '../Box/box-look';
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
 * a soft ground, the `on-sunken` edge, `bgFade` and `transition` are a `Box`'s.
 */
type RowButtonLayoutProps = Omit<BoxPropsWithoutHostRoles, 'scroll' | 'columns' | 'rows' | 'autoRows' | 'container' | 'below' | 'androidElevation' | 'maxHeight' | 'position' | 'controlsScrollMargin'>;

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
  /**
   * The id of the words that describe the button after its name, for a row
   * whose `aria-label` replaces what it shows. Native has no such link: a
   * `cover` row leaves its words on the screen as elements of their own, read
   * before the button; without `cover` it is web only, so put what matters in
   * the `aria-label`.
   */
  'aria-describedby'?: string;
  disabled?: boolean;
  position?: Exclude<BoxPosition, 'fixed' | 'sticky' | 'static'>;
  /** `Box`'s, without the CSS expression: only a sticky box reads one. */
  top?: BoxOffset;
  /** Spacing units, without `Box`'s CSS expression. */
  pr?: number;
  /** `Box`'s shadow under the row: a card that is one button. */
  shadow?: BoxShadow;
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
   * `radio`: the row is one choice of a group where one is chosen, and says
   * which with `checked`. Put the rows in a group that has the `radiogroup`
   * role and a name. Every row is its own tab stop, and the press is what
   * chooses it: the arrow keys do not move between the rows, and a group that
   * is one tab stop with a roving focus is the caller's to build. Unset, the
   * row is a button.
   */
  role?: 'radio';
  /**
   * Whether this `role="radio"` row is the chosen one: "checked" to a screen
   * reader on both renderers, and unset is not chosen. Only a radio reads it; a
   * radio reads no `pressed`. The look of it is the caller's (`outline`, `bg`).
   */
  checked?: boolean;
  /**
   * Keeps the caller's look in every state: no hover wash (no pressed wash on
   * native), and no row ring or corner of its own under the keyboard focus, so
   * a card keeps its radius and ground. Give it a `focusRing` (Box's) to show
   * the keyboard where it is; a `plain` row without one shows the browser's.
   */
  plain?: boolean;
  /**
   * Stretches the press over the whole positioned box the row sits in: a card
   * that is one target, while what comes after the row stays its sibling, never
   * inside a button. Give the card `position="relative"`, make the row its
   * direct child, and `inert` what must let the press through.
   */
  cover?: boolean;
  /**
   * `ink`: under the pointer the words and icons turn primary, from the body
   * ink, in place of the wash: for a row that is a lone icon. Native has no
   * pointer and keeps the body ink. Unset, the wash (or nothing, when `plain`).
   */
  hover?: 'ink';
  /**
   * Sits in a line of text, as a lone icon in a header does: the words before
   * and after it stay on its line. Give it `width="auto"`. Web only: native has
   * no line for a view to sit in, and a flex parent lays both out alike.
   */
  inline?: boolean;
}
