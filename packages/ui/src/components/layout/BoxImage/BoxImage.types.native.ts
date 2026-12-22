import type { ImageProps, ImageStyle, StyleProp } from 'react-native';

import type { BoxBaseProps } from '../Box/Box.base';
import type { WithCorner } from '../Box/Box.types.native';
import type { BoxOnlyProps } from '../fixed-element.native';

/** The native `BoxImage`: the neutral `Box` props and a react-native `Image`'s own, its picture named by `src`. */
export interface BoxImageProps
  extends Omit<WithCorner<BoxBaseProps>, BoxOnlyProps | 'children'>,
    Omit<ImageProps, keyof BoxBaseProps | 'children' | 'source' | 'src' | 'srcSet' | 'style'> {
  src?: string;
  /** When the browser fetches the picture: accepted for a shared screen, and changes nothing here. */
  loading?: 'eager' | 'lazy';
  style?: StyleProp<ImageStyle>;
}
