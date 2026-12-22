import type * as React from 'react';

import type { LinkBaseProps } from './Link.base';

export type {
  LinkAppearance,
  LinkBaseProps,
  NavigateFunction,
  NavigateOptions,
  NavigateTarget,
  NavigationBinding,
  NavigationLocation,
  NavigationType,
  PortNavigateFunction,
} from './Link.base';
export type { NavigationProviderProps, SetSearchParams } from './navigation-context';
export type { SearchParamsInit } from './search-params';

/** The web `Link`: an anchor. `onClick` runs before the move; cancelling it (`preventDefault`) keeps the screen where it is. */
export interface LinkProps extends LinkBaseProps {
  onClick?: React.MouseEventHandler<HTMLAnchorElement>;
}
