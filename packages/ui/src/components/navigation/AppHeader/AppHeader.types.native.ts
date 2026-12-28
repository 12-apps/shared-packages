import type { UiBreakpoint } from '../../../tokens/breakpoints';

import type { AppHeaderBaseProps, AppHeaderDetailsBaseProps } from './AppHeader.base';

export type {
  AppHeaderBrandBaseProps as AppHeaderBrandProps,
  AppHeaderDetailRow,
  AppHeaderDetailsAction,
  AppHeaderDetailsPresentation,
  AppHeaderIdentityBaseProps as AppHeaderIdentityProps,
  AppHeaderPosition,
  AppHeaderStatusBaseProps as AppHeaderStatusProps,
} from './AppHeader.base';

/** The native bar: no `className` and no `elevateOnScroll`, which read the page. */
export interface AppHeaderProps extends AppHeaderBaseProps {
  /**
   * How far under the top edge a `fixed` bar sits, in design px: the height of
   * whatever already holds that edge (an offline bar). A `sticky` bar is held by
   * its scroller, so it takes no offset. @default 0
   */
  offsetTop?: number;
  /**
   * How wide the content may grow before it stops and centres: design px, or at
   * or under 1 a share of the bar. The surface still spans the screen.
   * @default the theme's `lg` breakpoint
   */
  maxWidth?: number | `${number}%` | 'none';
}

export interface AppHeaderDetailsProps extends AppHeaderDetailsBaseProps {
  /** Below this breakpoint `auto` chooses the sheet. @default 'sm' */
  breakpoint?: UiBreakpoint;
}
