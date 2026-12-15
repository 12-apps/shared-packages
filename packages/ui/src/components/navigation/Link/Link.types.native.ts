import type { GestureResponderEvent } from 'react-native';

import type { LinkBaseProps } from './Link.base';

export type {
  LinkAppearance,
  LinkBaseProps,
  NavigateFunction,
  NavigateOptions,
  NavigationBinding,
  NavigationLocation,
} from './Link.base';
export type { NavigationProviderProps } from './navigation-context';

/** The native `Link`: a pressable text (or the house button) that moves through the host's navigator. */
export interface LinkProps extends LinkBaseProps {
  /** Runs before the move. */
  onClick?: (event: GestureResponderEvent) => void;
}
