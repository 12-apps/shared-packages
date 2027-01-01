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
  /**
   * The words take the type and the ink of what is around the link (an `Alert`,
   * a table's cell), as an element does on the web, and a press reaches 48px.
   * The link then holds words alone. Left out, bare text is in `text.primary`.
   */
  color?: 'inherit';
  /** Read under react-native-web alone: a device has no tabs. */
  target?: string;
  /** Read under react-native-web alone. */
  rel?: string;
  onClick?: (event: GestureResponderEvent) => void;
  onPress?: (event: GestureResponderEvent) => void;
  /** For existing code only: it goes when its count is zero, and never holds a colour. */
  style?: StyleProp<ViewStyle>;
}

/** A native `BoxLink` to a screen of the host. */
export interface BoxLinkRouteProps extends PressableLinkProps, BoxLinkRoute {}

/** A native `BoxLink` to a plain address, which a device hands to the OS. */
export interface BoxLinkAddressProps extends PressableLinkProps, BoxLinkAddress {}

/**
 * The native `BoxLink`: the neutral `Box` props, a `Pressable`'s own, and
 * either `to` or `href`, never both. `onClick` keeps its web name; `onPress`
 * is accepted too, and both fire. There is no `sx` and no `className`, and
 * `style` is for existing code only, never for a colour.
 */
export type BoxLinkProps = BoxLinkRouteProps | BoxLinkAddressProps;
