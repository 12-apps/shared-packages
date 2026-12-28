import type { StyleProp, ViewProps, ViewStyle } from 'react-native';

import type { BlockquoteBaseProps } from './Blockquote.base';

export type { BlockquoteBaseProps, BlockquoteVariant } from './Blockquote.base';

/** The native `Blockquote`: the shared contract, plus a react-native `View`'s own props. */
export type BlockquoteProps = BlockquoteBaseProps &
  Omit<ViewProps, keyof BlockquoteBaseProps | 'style'> & {
    style?: StyleProp<ViewStyle>;
  };
