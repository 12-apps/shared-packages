import type { GestureResponderEvent, PressableProps, StyleProp, ViewStyle } from 'react-native';

import type { BoxBaseProps } from '../Box/Box.base';
import type { WithCorner } from '../Box/Box.types.native';
import type { BoxOnlyProps } from '../fixed-element.native';
import type { WordsAroundProps } from '../../../platform/words-around';

/**
 * The native `BoxButton`: the neutral `Box` props and a `Pressable`'s own.
 * `onClick` keeps its web name, so a shared screen need not know its renderer;
 * `onPress` is accepted too, and both fire. An interface, so an inline
 * callback reads its event's type.
 */
export interface BoxButtonProps
  extends Omit<WithCorner<BoxBaseProps>, BoxOnlyProps>,
    WordsAroundProps,
    Omit<PressableProps, keyof BoxBaseProps | 'children' | 'style' | 'disabled' | 'onPress'> {
  /** As on the web: anything but `button` runs the `onSubmit` of the `BoxForm` it is in. A device has no form reset. */
  type?: 'button' | 'submit';
  disabled?: boolean;
  /** Accepted so a shared screen compiles; a device has no pointer to hover, so nothing is drawn. */
  hover?: 'shade';
  /**
   * `link` draws the button as words in a sentence: no box of its own, the type
   * and the ink of what is around it, and `BoxLink`'s `soft` line under them.
   * It then holds words alone, and a press reaches 48px.
   */
  appearance?: 'link';
  /** Makes it a toggle. A device hears it as `aria-selected`, the state React Native reads. */
  'aria-pressed'?: boolean;
  onClick?: (event: GestureResponderEvent) => void;
  onPress?: (event: GestureResponderEvent) => void;
  style?: StyleProp<ViewStyle>;
}
