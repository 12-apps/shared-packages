import type { Breakpoint } from '@mui/material/styles/index.js';

import type {
  AppHeaderBaseProps,
  AppHeaderBrandBaseProps,
  AppHeaderDetailsBaseProps,
  AppHeaderIdentityBaseProps,
  AppHeaderStatusBaseProps,
} from './AppHeader.base';

export type {
  AppHeaderDetailRow,
  AppHeaderDetailsAction,
  AppHeaderDetailsPresentation,
  AppHeaderPosition,
} from './AppHeader.base';

export interface AppHeaderBrandProps extends AppHeaderBrandBaseProps {
  className?: string;
}

export interface AppHeaderStatusProps extends AppHeaderStatusBaseProps {
  className?: string;
}

export interface AppHeaderIdentityProps extends AppHeaderIdentityBaseProps {
  className?: string;
}

export interface AppHeaderProps extends AppHeaderBaseProps {
  /**
   * A CSS length the bar offsets itself by when `sticky`/`fixed` — for whatever
   * already occupies the top of the viewport (an impersonation banner, an
   * offline bar). Accepts a `var(--x, 0px)` so the offset can be published by
   * the element itself. @default 0
   */
  offsetTop?: number | string;
  /**
   * How wide the content may grow before it stops and centres. This is what
   * makes one bar work on a phone and on a desktop: the surface still spans the
   * viewport, the content does not. @default 1200
   */
  maxWidth?: number | string;
  /** Raise a shadow once the page has scrolled under the bar. @default false */
  elevateOnScroll?: boolean;
  className?: string;
}

export interface AppHeaderDetailsProps extends AppHeaderDetailsBaseProps {
  /** Below this breakpoint `auto` chooses the sheet. @default 'sm' */
  breakpoint?: Breakpoint;
  className?: string;
}
