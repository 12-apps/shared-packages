import type { GestureResponderEvent } from 'react-native';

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

/** The native `Link`: a pressable text (or the house button) that moves through the host's navigator. */
export interface LinkProps extends LinkBaseProps {
  /** Runs before the move. */
  onClick?: (event: GestureResponderEvent) => void;
}
