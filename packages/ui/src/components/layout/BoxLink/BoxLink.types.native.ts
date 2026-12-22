import type { GestureResponderEvent, PressableProps, StyleProp, ViewStyle } from 'react-native';

import type { BoxLinkAddress, BoxLinkLook, BoxLinkRoute } from './BoxLink.base';
import type { BoxBaseProps } from '../Box/Box.base';
import type { WithCorner } from '../Box/Box.types.native';
import type { BoxOnlyProps } from '../fixed-element.native';

/** The neutral `Box` props and a `Pressable`'s own. */
interface PressableLinkProps
  extends Omit<WithCorner<BoxBaseProps>, BoxOnlyProps>,
    Omit<PressableProps, keyof BoxBaseProps | 'children' | 'style' | 'disabled' | 'onPress'>,
    BoxLinkLook {
  /** Read under react-native-web alone: a device has no tabs. */
  target?: string;
  /** Read under react-native-web alone. */
  rel?: string;
  onClick?: (event: GestureResponderEvent) => void;
  onPress?: (event: GestureResponderEvent) => void;
  style?: StyleProp<ViewStyle>;
}

/** A native `BoxLink` to a screen of the host. */
export interface BoxLinkRouteProps extends PressableLinkProps, BoxLinkRoute {}

/** A native `BoxLink` to a plain address, which a device hands to the OS. */
export interface BoxLinkAddressProps extends PressableLinkProps, BoxLinkAddress {}

/**
 * The native `BoxLink`: the neutral `Box` props, a `Pressable`'s own, and
 * either `to` or `href`, never both. `onClick` keeps its web name; `onPress`
 * is accepted too, and both fire.
 */
export type BoxLinkProps = BoxLinkRouteProps | BoxLinkAddressProps;
