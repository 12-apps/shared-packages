import type { StyleProp, TextStyle, ViewProps } from 'react-native';

import type { CodeBaseProps } from './Code.base';

export type { CodeBaseProps, CodeVariant } from './Code.base';

/**
 * The native `Code`: the shared contract, plus a react-native `View`'s own
 * props. `inline` draws a `Text` (so it can sit inside another one) and the
 * blocks a `View`; `style` reaches whichever it is.
 */
export type CodeProps = CodeBaseProps &
  Omit<ViewProps, keyof CodeBaseProps | 'style'> & {
    style?: StyleProp<TextStyle>;
  };
